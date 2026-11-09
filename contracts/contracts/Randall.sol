// SPDX-License-Identifier: MIT
pragma solidity ^0.8.27;

import {FHE, ebool, euint8, euint16, euint64, externalEuint8} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaEthereumConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {IERC7984} from "@openzeppelin/confidential-contracts/interfaces/IERC7984.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @title Randall
/// @author Randall
/// @notice Confidential timed number raffle (tiles 1–30) on Sepolia, paid in cUSDC (ERC-7984).
///
/// @dev What is encrypted vs public:
///
///   ENCRYPTED  each slip's tiles, how many tiles were filled, the multiplier, the stake,
///              the round pot, every player's hits, every player's winnings / pending balance,
///              lifetime volume and house fees.
///   PUBLIC     that an address entered a round, how many players entered, the winning tile
///              (FHE random, publicly decrypted), and H = total winning tickets in the round
///              (the only plaintext divisor the pari-mutuel split needs).
///
///   Every scored player receives an encrypted credit (zero for losers) and anyone may call
///   `claim()`, so neither a credit nor a claim reveals who won.
///
/// Round lifecycle (every step is permissionless except the house controls):
///
///   1. OPEN      `enter()` — encrypted slip; cost pulled with `confidentialTransferFrom`
///   2. CLOSE     0 players → roll pot; 1 player → encrypted refund (`closeRound` / `soloExit`)
///   3. DRAW      2+ players → `draw()` samples an encrypted uniform tile, marks it public
///   4. REVEAL    `revealWinning()` with KMS proof → plaintext winning tile
///   5. SCORE     `scoreBatch()` — encrypted hits per slip, encrypted H; last batch publishes H
///   6. FINALIZE  `finalize()` with KMS proof of H → encrypted per-ticket prize (or full rollover)
///   7. CREDIT    `creditBatch()` — every slip gets `hits × perTicket` added to encrypted pending
///   8. CLAIM     `claim()` — confidential transfer of the caller's pending balance
contract Randall is ZamaEthereumConfig, ReentrancyGuard {
    uint8 public constant NUMBER_COUNT = 30;
    uint8 public constant MAX_PICKS = 5;
    uint8 public constant MAX_MULTIPLIER = 5;
    uint16 public constant HOUSE_BPS = 1500;
    /// @notice One ticket in cUSDC base units (1 cUSDC, 6 decimals).
    uint64 public constant TICKET_PRICE = 1_000_000;

    uint32 public constant MAX_PLAYERS_PER_ROUND = 32;
    /// @dev Keeps each scoring / crediting tx well under the 20M HCU per-tx cap.
    uint32 public constant MAX_BATCH = 8;

    uint64 public constant MIN_ROUND_DURATION = 60;
    uint64 public constant MAX_ROUND_DURATION = 7 days;

    enum Status {
        Open,
        Drawing,
        Scoring,
        Splitting,
        Crediting,
        Settled
    }

    struct Round {
        uint64 endsAt;
        Status status;
        uint8 winningNumber;
        uint16 winningTickets;
        uint32 playerCount;
        uint32 cursor;
        euint8 encryptedWinning;
        euint16 encryptedWinningTickets;
        euint64 pot;
        euint64 perTicket;
    }

    struct Slip {
        euint8[5] tiles;
        euint8 multiplier;
        euint64 stake;
        euint8 hits;
    }

    IERC7984 public immutable cusdc;
    address public house;
    uint64 public roundDuration;
    bool public paused;
    uint256 public currentRoundId;

    euint64 private _totalVolume;
    euint64 private _houseFees;
    bytes32 public lastVolumeRevealHandle;
    uint256 public lastVolumeRevealRound;

    mapping(uint256 roundId => Round) private _rounds;
    mapping(uint256 roundId => address[]) private _players;
    mapping(uint256 roundId => mapping(address player => Slip)) private _slips;
    mapping(uint256 roundId => mapping(address player => bool)) public hasEntered;
    mapping(address account => euint64) private _pending;
    mapping(address account => euint64) private _winnings;

    event Entered(uint256 indexed roundId, address indexed player, uint32 playerCount);
    event RoundOpened(uint256 indexed roundId, uint64 endsAt);
    event RoundClosedEmpty(uint256 indexed roundId);
    event SoloRefunded(uint256 indexed roundId, address indexed player);
    event Drawn(uint256 indexed roundId, bytes32 encryptedWinning);
    event WinningRevealed(uint256 indexed roundId, uint8 winningNumber);
    event Scored(uint256 indexed roundId, uint32 scored, uint32 total);
    event WinningTicketsPublished(uint256 indexed roundId, bytes32 handle);
    event Finalized(uint256 indexed roundId, uint8 winningNumber, uint16 winningTickets);
    event Credited(uint256 indexed roundId, uint32 credited, uint32 total);
    event Settled(uint256 indexed roundId, uint8 winningNumber, uint16 winningTickets);
    event Claimed(address indexed account, bytes32 amountHandle);
    event HouseFeesClaimed(address indexed house, bytes32 amountHandle);
    event VolumeRevealed(uint256 indexed roundId, bytes32 handle);
    event HouseUpdated(address indexed house);
    event RoundDurationUpdated(uint64 duration);
    event PausedUpdated(bool paused);

    error ZeroAddress();
    error InvalidHouse();
    error NotHouse();
    error Paused();
    error BadDuration();
    error NotOpen();
    error RoundLive();
    error RoundFull();
    error AlreadyEntered();
    error WrongStatus();
    error NeedsDraw();
    error NotSolo();
    error BadWinning();
    error BadBatch();
    error NothingToClaim();
    error AlreadyRevealed();

    modifier onlyHouse() {
        if (msg.sender != house) revert NotHouse();
        _;
    }

    modifier whenNotPaused() {
        if (paused) revert Paused();
        _;
    }

    /// @param cusdc_ ERC-7984 confidential USDC (6 decimals).
    /// @param house_ Treasury for the 15% cut and admin for duration / pause / volume reveal.
    /// @param roundDuration_ Seconds per open round. Defaults to 300 (5 min) when zero.
    constructor(address cusdc_, address house_, uint64 roundDuration_) {
        if (cusdc_ == address(0)) revert ZeroAddress();
        cusdc = IERC7984(cusdc_);
        _setHouse(house_);
        _setRoundDuration(roundDuration_ == 0 ? 300 : roundDuration_);

        _totalVolume = FHE.asEuint64(0);
        _houseFees = FHE.asEuint64(0);
        _shareWithHouse(_totalVolume);
        _shareWithHouse(_houseFees);

        _openRound(FHE.asEuint64(0));
    }

    // -------------------------------------------------------------------------
    // house controls
    // -------------------------------------------------------------------------

    function setHouse(address next) external onlyHouse whenNotPaused {
        _setHouse(next);
        _shareWithHouse(_totalVolume);
        _shareWithHouse(_houseFees);
        emit HouseUpdated(next);
    }

    /// @notice Applies to newly opened rounds; the current round keeps its `endsAt`.
    function setRoundDuration(uint64 next) external onlyHouse whenNotPaused {
        _setRoundDuration(next);
    }

    /// @notice Emergency freeze. Blocks every mutating call except this one.
    function setPaused(bool next) external onlyHouse {
        paused = next;
        emit PausedUpdated(next);
    }

    /// @notice Publishes the current lifetime-volume handle for anyone to decrypt.
    /// @dev Later entries produce a new handle, which stays private until the next reveal.
    function revealVolume() external onlyHouse whenNotPaused returns (bytes32 handle) {
        handle = FHE.toBytes32(_totalVolume);
        if (handle == lastVolumeRevealHandle) revert AlreadyRevealed();
        FHE.makePubliclyDecryptable(_totalVolume);
        lastVolumeRevealHandle = handle;
        lastVolumeRevealRound = currentRoundId;
        emit VolumeRevealed(currentRoundId, handle);
    }

    function claimHouseFees() external nonReentrant onlyHouse whenNotPaused returns (euint64 transferred) {
        euint64 amount = _houseFees;
        FHE.allowTransient(amount, address(cusdc));
        transferred = cusdc.confidentialTransfer(house, amount);
        _houseFees = FHE.sub(amount, transferred);
        _shareWithHouse(_houseFees);
        emit HouseFeesClaimed(house, FHE.toBytes32(transferred));
    }

    // -------------------------------------------------------------------------
    // playing
    // -------------------------------------------------------------------------

    /// @notice Enter the current round with one encrypted slip.
    /// @dev Caller must first `cusdc.setOperator(address(this), until)`.
    ///      Tiles outside 1..30 count as empty; a multiplier outside 1..5 voids the slip.
    ///      A repeated tile counts as two tickets on that tile.
    ///      If the cUSDC balance cannot cover the cost, nothing moves and the slip is void —
    ///      on-chain it looks exactly like a funded slip.
    function enter(
        externalEuint8[5] calldata tiles,
        externalEuint8 multiplier,
        bytes calldata inputProof
    ) external nonReentrant whenNotPaused {
        uint256 roundId = currentRoundId;
        Round storage r = _rounds[roundId];
        if (r.status != Status.Open || block.timestamp >= r.endsAt) revert NotOpen();
        if (hasEntered[roundId][msg.sender]) revert AlreadyEntered();
        if (r.playerCount >= MAX_PLAYERS_PER_ROUND) revert RoundFull();

        Slip storage s = _slips[roundId][msg.sender];
        euint8 zero = FHE.asEuint8(0);

        euint8 filled = zero;
        for (uint256 i; i < MAX_PICKS; ++i) {
            euint8 tile = FHE.fromExternal(tiles[i], inputProof);
            ebool valid = FHE.and(FHE.ge(tile, uint8(1)), FHE.le(tile, NUMBER_COUNT));
            tile = FHE.select(valid, tile, zero);
            filled = FHE.add(filled, FHE.asEuint8(valid));
            s.tiles[i] = tile;
        }

        euint8 mult = FHE.fromExternal(multiplier, inputProof);
        ebool multValid = FHE.and(FHE.ge(mult, uint8(1)), FHE.le(mult, MAX_MULTIPLIER));
        mult = FHE.select(multValid, mult, zero);

        euint64 cost = FHE.mul(FHE.asEuint64(FHE.mul(filled, mult)), TICKET_PRICE);
        FHE.allowTransient(cost, address(cusdc));
        euint64 paid = cusdc.confidentialTransferFrom(msg.sender, address(this), cost);

        ebool funded = FHE.eq(paid, cost);
        mult = FHE.select(funded, mult, zero);

        s.multiplier = mult;
        s.stake = paid;
        for (uint256 i; i < MAX_PICKS; ++i) {
            _shareWithPlayer(s.tiles[i], msg.sender);
        }
        _shareWithPlayer(mult, msg.sender);
        _shareWithPlayer(paid, msg.sender);

        r.pot = FHE.add(r.pot, paid);
        FHE.allowThis(r.pot);
        _totalVolume = FHE.add(_totalVolume, paid);
        _shareWithHouse(_totalVolume);

        hasEntered[roundId][msg.sender] = true;
        _players[roundId].push(msg.sender);
        r.playerCount += 1;
        emit Entered(roundId, msg.sender, r.playerCount);
    }

    /// @notice A lone player may take their stake back while the round is still open.
    function soloExit() external nonReentrant whenNotPaused {
        Round storage r = _rounds[currentRoundId];
        if (r.status != Status.Open) revert WrongStatus();
        if (r.playerCount != 1 || _players[currentRoundId][0] != msg.sender) revert NotSolo();
        _refundSolo(currentRoundId);
    }

    /// @notice After the clock: rolls an empty round, refunds a solo round.
    function closeRound() external nonReentrant whenNotPaused {
        uint256 roundId = currentRoundId;
        Round storage r = _rounds[roundId];
        if (r.status != Status.Open) revert WrongStatus();
        if (block.timestamp < r.endsAt) revert RoundLive();

        if (r.playerCount == 0) {
            r.status = Status.Settled;
            emit RoundClosedEmpty(roundId);
            _openRound(r.pot);
            return;
        }
        if (r.playerCount == 1) {
            _refundSolo(roundId);
            return;
        }
        revert NeedsDraw();
    }

    /// @notice Samples the encrypted winning tile and marks it publicly decryptable.
    function draw() external nonReentrant whenNotPaused {
        uint256 roundId = currentRoundId;
        Round storage r = _rounds[roundId];
        if (r.status != Status.Open) revert WrongStatus();
        if (block.timestamp < r.endsAt) revert RoundLive();
        if (r.playerCount < 2) revert NeedsDraw();

        euint8 winning = _drawUniformWinning();
        FHE.allowThis(winning);
        FHE.makePubliclyDecryptable(winning);
        r.encryptedWinning = winning;
        r.status = Status.Drawing;
        emit Drawn(roundId, FHE.toBytes32(winning));
    }

    /// @notice Records the winning tile from a KMS public-decryption proof.
    function revealWinning(
        bytes calldata abiEncodedClearValues,
        bytes calldata decryptionProof
    ) external nonReentrant whenNotPaused {
        uint256 roundId = currentRoundId;
        Round storage r = _rounds[roundId];
        if (r.status != Status.Drawing) revert WrongStatus();

        bytes32[] memory handles = new bytes32[](1);
        handles[0] = FHE.toBytes32(r.encryptedWinning);
        FHE.checkSignatures(handles, abiEncodedClearValues, decryptionProof);

        uint8 winning = uint8(abi.decode(abiEncodedClearValues, (uint256)));
        if (winning == 0 || winning > NUMBER_COUNT) revert BadWinning();

        r.winningNumber = winning;
        r.status = Status.Scoring;
        r.cursor = 0;
        r.encryptedWinningTickets = FHE.asEuint16(0);
        FHE.allowThis(r.encryptedWinningTickets);
        emit WinningRevealed(roundId, winning);
    }

    /// @notice Computes encrypted hits for the next `count` slips. The final batch publishes H.
    function scoreBatch(uint32 count) external nonReentrant whenNotPaused {
        uint256 roundId = currentRoundId;
        Round storage r = _rounds[roundId];
        if (r.status != Status.Scoring) revert WrongStatus();
        if (count == 0 || count > MAX_BATCH) revert BadBatch();

        address[] storage players = _players[roundId];
        uint32 end = r.cursor + count;
        if (end > players.length) end = uint32(players.length);

        uint8 winning = r.winningNumber;
        euint8 zero = FHE.asEuint8(0);
        euint16 total = r.encryptedWinningTickets;

        for (uint32 i = r.cursor; i < end; ++i) {
            Slip storage s = _slips[roundId][players[i]];
            euint8 hits = zero;
            for (uint256 k; k < MAX_PICKS; ++k) {
                hits = FHE.add(hits, FHE.select(FHE.eq(s.tiles[k], winning), s.multiplier, zero));
            }
            s.hits = hits;
            _shareWithPlayer(hits, players[i]);
            total = FHE.add(total, FHE.asEuint16(hits));
        }

        r.encryptedWinningTickets = total;
        FHE.allowThis(total);
        r.cursor = end;
        emit Scored(roundId, end, uint32(players.length));

        if (end == players.length) {
            FHE.makePubliclyDecryptable(total);
            r.status = Status.Splitting;
            emit WinningTicketsPublished(roundId, FHE.toBytes32(total));
        }
    }

    /// @notice Applies H from a KMS proof. H = 0 rolls the whole pot; otherwise fixes the per-ticket prize.
    function finalize(
        bytes calldata abiEncodedClearValues,
        bytes calldata decryptionProof
    ) external nonReentrant whenNotPaused {
        uint256 roundId = currentRoundId;
        Round storage r = _rounds[roundId];
        if (r.status != Status.Splitting) revert WrongStatus();

        bytes32[] memory handles = new bytes32[](1);
        handles[0] = FHE.toBytes32(r.encryptedWinningTickets);
        FHE.checkSignatures(handles, abiEncodedClearValues, decryptionProof);

        uint16 winners = uint16(abi.decode(abiEncodedClearValues, (uint256)));
        r.winningTickets = winners;
        emit Finalized(roundId, r.winningNumber, winners);

        if (winners == 0) {
            r.status = Status.Settled;
            emit Settled(roundId, r.winningNumber, 0);
            _openRound(r.pot);
            return;
        }

        euint64 houseCut = FHE.div(FHE.mul(r.pot, uint64(HOUSE_BPS)), 10_000);
        euint64 prize = FHE.sub(r.pot, houseCut);
        euint64 perTicket = FHE.div(prize, uint64(winners));
        euint64 dust = FHE.sub(prize, FHE.mul(perTicket, uint64(winners)));

        _houseFees = FHE.add(_houseFees, FHE.add(houseCut, dust));
        _shareWithHouse(_houseFees);

        r.perTicket = perTicket;
        FHE.allowThis(perTicket);
        r.cursor = 0;
        r.status = Status.Crediting;
    }

    /// @notice Adds `hits × perTicket` to the next `count` players' encrypted pending balances.
    /// @dev Every player is credited (losers get an encrypted zero), so credits reveal nothing.
    function creditBatch(uint32 count) external nonReentrant whenNotPaused {
        uint256 roundId = currentRoundId;
        Round storage r = _rounds[roundId];
        if (r.status != Status.Crediting) revert WrongStatus();
        if (count == 0 || count > MAX_BATCH) revert BadBatch();

        address[] storage players = _players[roundId];
        uint32 end = r.cursor + count;
        if (end > players.length) end = uint32(players.length);

        euint64 perTicket = r.perTicket;
        for (uint32 i = r.cursor; i < end; ++i) {
            address player = players[i];
            euint64 won = FHE.mul(FHE.asEuint64(_slips[roundId][player].hits), perTicket);
            _pending[player] = FHE.add(_pending[player], won);
            _winnings[player] = FHE.add(_winnings[player], won);
            _shareWithPlayer(_pending[player], player);
            _shareWithPlayer(_winnings[player], player);
        }

        r.cursor = end;
        emit Credited(roundId, end, uint32(players.length));

        if (end == players.length) {
            r.status = Status.Settled;
            emit Settled(roundId, r.winningNumber, r.winningTickets);
            _openRound(FHE.asEuint64(0));
        }
    }

    /// @notice Sends the caller's encrypted pending balance. Anyone may call; non-winners move zero.
    function claim() external nonReentrant whenNotPaused returns (euint64 transferred) {
        euint64 amount = _pending[msg.sender];
        if (!FHE.isInitialized(amount)) revert NothingToClaim();
        FHE.allowTransient(amount, address(cusdc));
        transferred = cusdc.confidentialTransfer(msg.sender, amount);
        _pending[msg.sender] = FHE.sub(amount, transferred);
        _shareWithPlayer(_pending[msg.sender], msg.sender);
        emit Claimed(msg.sender, FHE.toBytes32(transferred));
    }

    // -------------------------------------------------------------------------
    // views (handles are bytes32; decrypt via the Zama relayer)
    // -------------------------------------------------------------------------

    function getRound(
        uint256 roundId
    )
        external
        view
        returns (
            uint64 endsAt,
            uint8 status,
            uint8 winningNumber,
            uint16 winningTickets,
            uint32 playerCount,
            uint32 cursor,
            bytes32 encryptedWinning,
            bytes32 encryptedWinningTickets
        )
    {
        Round storage r = _rounds[roundId];
        return (
            r.endsAt,
            uint8(r.status),
            r.winningNumber,
            r.winningTickets,
            r.playerCount,
            r.cursor,
            FHE.toBytes32(r.encryptedWinning),
            FHE.toBytes32(r.encryptedWinningTickets)
        );
    }

    function playersOf(uint256 roundId) external view returns (address[] memory) {
        return _players[roundId];
    }

    /// @notice Encrypted slip handles. Only `player` (and this contract) may decrypt them.
    function slipOf(
        uint256 roundId,
        address player
    ) external view returns (bytes32[5] memory tiles, bytes32 multiplier, bytes32 stake, bytes32 hits) {
        Slip storage s = _slips[roundId][player];
        for (uint256 i; i < MAX_PICKS; ++i) {
            tiles[i] = FHE.toBytes32(s.tiles[i]);
        }
        return (tiles, FHE.toBytes32(s.multiplier), FHE.toBytes32(s.stake), FHE.toBytes32(s.hits));
    }

    function pendingOf(address account) external view returns (bytes32) {
        return FHE.toBytes32(_pending[account]);
    }

    function winningsOf(address account) external view returns (bytes32) {
        return FHE.toBytes32(_winnings[account]);
    }

    /// @notice House-decryptable; public only after `revealVolume()` on that exact handle.
    function volumeHandle() external view returns (bytes32) {
        return FHE.toBytes32(_totalVolume);
    }

    function houseFeesHandle() external view returns (bytes32) {
        return FHE.toBytes32(_houseFees);
    }

    /// @notice Encrypted pot of the current round (contract-only ACL; never public).
    function potHandle(uint256 roundId) external view returns (bytes32) {
        return FHE.toBytes32(_rounds[roundId].pot);
    }

    // -------------------------------------------------------------------------
    // internal
    // -------------------------------------------------------------------------

    /// @dev Uniform 1..30 by rejection sampling: accept r < 60 (60 = 2 × 30) from up to four
    ///      draws, else fall back to the last. Bias is (4/64)^4 ≈ 1.5e-5 on the fallback lane.
    function _drawUniformWinning() private returns (euint8 winning) {
        euint8 r0 = FHE.randEuint8(64);
        euint8 r1 = FHE.randEuint8(64);
        euint8 r2 = FHE.randEuint8(64);
        euint8 r3 = FHE.randEuint8(64);

        euint8 c0 = FHE.add(FHE.rem(r0, uint8(30)), uint8(1));
        euint8 c1 = FHE.add(FHE.rem(r1, uint8(30)), uint8(1));
        euint8 c2 = FHE.add(FHE.rem(r2, uint8(30)), uint8(1));
        euint8 c3 = FHE.add(FHE.rem(r3, uint8(30)), uint8(1));

        winning = c3;
        winning = FHE.select(FHE.lt(r2, uint8(60)), c2, winning);
        winning = FHE.select(FHE.lt(r1, uint8(60)), c1, winning);
        winning = FHE.select(FHE.lt(r0, uint8(60)), c0, winning);
    }

    function _refundSolo(uint256 roundId) private {
        Round storage r = _rounds[roundId];
        address player = _players[roundId][0];
        euint64 stake = _slips[roundId][player].stake;

        FHE.allowTransient(stake, address(cusdc));
        euint64 refunded = cusdc.confidentialTransfer(player, stake);

        euint64 carry = FHE.sub(r.pot, refunded);
        _totalVolume = FHE.sub(_totalVolume, refunded);
        _shareWithHouse(_totalVolume);

        r.status = Status.Settled;
        emit SoloRefunded(roundId, player);
        _openRound(carry);
    }

    function _openRound(euint64 carry) private {
        currentRoundId += 1;
        Round storage r = _rounds[currentRoundId];
        r.endsAt = uint64(block.timestamp + roundDuration);
        r.status = Status.Open;
        r.pot = carry;
        FHE.allowThis(carry);
        emit RoundOpened(currentRoundId, r.endsAt);
    }

    function _shareWithPlayer(euint8 v, address player) private {
        FHE.allowThis(v);
        FHE.allow(v, player);
    }

    function _shareWithPlayer(euint64 v, address player) private {
        FHE.allowThis(v);
        FHE.allow(v, player);
    }

    function _shareWithHouse(euint64 v) private {
        FHE.allowThis(v);
        FHE.allow(v, house);
    }

    function _setHouse(address next) private {
        if (next == address(0) || next == address(this)) revert InvalidHouse();
        house = next;
    }

    function _setRoundDuration(uint64 next) private {
        if (next < MIN_ROUND_DURATION || next > MAX_ROUND_DURATION) revert BadDuration();
        roundDuration = next;
        emit RoundDurationUpdated(next);
    }
}
