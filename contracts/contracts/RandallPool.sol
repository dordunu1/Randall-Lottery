// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {FHE, euint8, ebool} from "@fhevm/solidity/lib/FHE.sol";
import {ZamaPolygonConfig} from "@fhevm/solidity/config/ZamaConfig.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {ReentrancyGuard} from "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

/// @title RandallPool
/// @author Randall
/// @notice Timed number raffle (1–30) on Polygon Amoy with a confidential draw and a plain USDC pot.
///
/// @dev High-level round lifecycle (all steps except public decrypt are on-chain transactions):
///
///   1. OPEN     — players call `enter()` with plain test USDC until `endsAt`
///   2. CLOSE    — if 0–1 players after `endsAt`, `closeRound()` refunds solo / rolls empty pot (no FHE)
///   3. DRAW     — if 2+ players, anyone calls `draw()` after the clock; Zama FHE samples winning number
///   4. DECRYPT  — off-chain only: keeper or client runs Zama SDK decryptPublicValues on the handle
///   5. SETTLE   — anyone submits cleartext + KMS proof; contract credits winners, opens next round
///   6. CLAIM    — each winner pulls their own USDC with `claim()`
///
/// Solo rounds: one player may call `soloExit()` anytime while open, or keeper calls `closeRound()` after
/// `endsAt` — full USDC refund, no draw, next round opens immediately.
///
/// FHE is used ONLY for the winning number. Stakes, house cut, and payouts are ordinary ERC-20 USDC.
/// Native POL is used only for transaction gas (off-chain wallets / keeper).
///
/// Solvency invariant: `usdc.balanceOf(this) >= totalPending + unallocated()`
contract RandallPool is ZamaPolygonConfig, ReentrancyGuard {
    using SafeERC20 for IERC20;

    uint8 public constant NUMBER_COUNT = 30;
    uint8 public constant MAX_PICKS = 5;
    uint8 public constant MAX_MULTIPLIER = 5;
    uint16 public constant HOUSE_BPS = 1500;

    /// @notice Price of one ticket in USDC base units (1 USDC with 6 decimals).
    uint256 public constant TICKET_PRICE = 1_000_000;

    uint32 public constant MAX_ENTRIES_PER_ROUND = 100;

    enum Status {
        Open,
        Drawing,
        Settled
    }

    struct Round {
        uint64 endsAt;
        Status status;
        euint8 encryptedWinning;
        uint8 winningNumber;
        uint256 pot;
        uint256 deposited;
        uint256 prize;
        uint256 houseCut;
        uint256 share;
        uint32 ticketCount;
        uint32 winnerCount;
        uint32 playerCount;
        address soloPlayer;
        bool handlePublished;
    }

    IERC20 public immutable usdc;
    address public house;
    uint64 public roundDuration;
    bool public paused;
    uint256 public currentRoundId;
    uint256 public totalPending;
    uint256 public totalVolume;
    /// @notice Lifetime house cuts (+ dust) accrued across all settled draws with winners.
    uint256 public totalHouseFees;
    /// @notice Unclaimed house-fee balance (separate from player `pending`).
    uint256 public houseFeePending;
    /// @notice Lifetime house fees withdrawn via `claimHouseFees()`.
    uint256 public totalHouseWithdrawn;

    mapping(uint256 roundId => Round) public rounds;
    mapping(uint256 roundId => mapping(uint8 number => address[])) public seats;
    mapping(uint256 roundId => mapping(address player => uint8)) public pickCount;
    mapping(uint256 roundId => mapping(address player => mapping(uint8 number => bool))) public picked;
    mapping(address account => uint256 amount) public pending;
    mapping(address account => uint256 amount) public depositedOf;
    mapping(uint256 roundId => mapping(address player => uint256 amount)) public roundDepositedOf;
    mapping(uint256 roundId => mapping(address player => bool)) private roundJoined;

    event Entered(uint256 indexed roundId, address indexed player, uint8[] numbers, uint8 multiplier, uint256 cost);
    event VolumeRecorded(uint256 indexed roundId, address indexed player, uint256 amount, uint256 totalVolume);
    event Drawn(uint256 indexed roundId, bytes32 encryptedWinning);
    event Settled(uint256 indexed roundId, uint8 winningNumber, uint256 prize, uint256 houseCut);
    event Claimed(address indexed account, uint256 amount);
    event HouseFeesClaimed(address indexed house, uint256 amount, uint256 totalWithdrawn);
    event HouseUpdated(address indexed house);
    event RoundDurationUpdated(uint64 duration);
    event PausedUpdated(bool paused);
    event RoundOpened(uint256 indexed roundId, uint64 endsAt, uint256 rollover);
    event SoloExited(uint256 indexed roundId, address indexed player, uint256 refund);
    event RoundClosedEmpty(uint256 indexed roundId, uint256 rollover);
    event SurplusSkimmed(address indexed to, uint256 amount);

    error ZeroAddress();
    error InvalidHouse();
    error NotOpen();
    error RoundLive();
    error BadPicks();
    error TooManyPicks();
    error DupNumber();
    error BadNumber();
    error WrongStatus();
    error BadWinning();
    error EmptyProof();
    error NothingToClaim();
    error NotHouse();
    error Insolvency();
    error AlreadyPublished();
    error RoundFull();
    error NotSolo();
    error NeedsDraw();
    error NothingToRefund();
    error HouseFeesOutstanding();
    error NoSurplus();
    error BadDuration();
    error Paused();

    /// @dev Floor / ceiling for `setRoundDuration` and the constructor (1 min … 7 days).
    uint64 public constant MIN_ROUND_DURATION = 60;
    uint64 public constant MAX_ROUND_DURATION = 7 days;

    modifier onlyHouse() {
        if (msg.sender != house) revert NotHouse();
        _;
    }

    modifier whenNotPaused() {
        if (paused) revert Paused();
        _;
    }

    /// @param usdc_ Circle test USDC on Amoy.
    /// @param house_ Treasury for the 15% cut (also the admin for duration / house transfers).
    /// @param roundDuration_ Seconds per open round. Defaults to 300 (5 min) when zero.
    constructor(address usdc_, address house_, uint64 roundDuration_) {
        if (usdc_ == address(0)) revert ZeroAddress();
        _setHouse(house_);
        usdc = IERC20(usdc_);
        uint64 duration = roundDuration_ == 0 ? 300 : roundDuration_;
        _setRoundDuration(duration);
        _openRound(0);
    }

    function setHouse(address next) external onlyHouse whenNotPaused {
        if (houseFeePending > 0) revert HouseFeesOutstanding();
        _setHouse(next);
        emit HouseUpdated(next);
    }

    /// @notice House-only. Applies to newly opened rounds; the current open round keeps its `endsAt`.
    function setRoundDuration(uint64 next) external onlyHouse whenNotPaused {
        _setRoundDuration(next);
    }

    /// @notice House-only emergency freeze. Blocks every mutating call except this one (so you can unpause).
    function setPaused(bool next) external onlyHouse {
        paused = next;
        emit PausedUpdated(next);
    }

    /// @notice Buy tickets with plain USDC. Requires prior `usdc.approve(this, cost)`.
    function enter(uint8[] calldata numbers, uint8 multiplier) external nonReentrant whenNotPaused {
        uint256 roundId = currentRoundId;
        Round storage r = rounds[roundId];
        if (r.status != Status.Open || block.timestamp >= r.endsAt) revert NotOpen();

        uint256 n = numbers.length;
        if (n == 0 || n > MAX_PICKS) revert BadPicks();
        if (multiplier == 0 || multiplier > MAX_MULTIPLIER) revert BadPicks();
        if (uint256(pickCount[roundId][msg.sender]) + n > MAX_PICKS) revert TooManyPicks();

        uint32 newTickets = uint32(n * multiplier);
        if (uint256(r.ticketCount) + newTickets > MAX_ENTRIES_PER_ROUND) revert RoundFull();

        for (uint256 i; i < n; ++i) {
            uint8 number = numbers[i];
            if (number == 0 || number > NUMBER_COUNT) revert BadNumber();
            if (picked[roundId][msg.sender][number]) revert DupNumber();
            picked[roundId][msg.sender][number] = true;
            for (uint256 m; m < multiplier; ++m) {
                seats[roundId][number].push(msg.sender);
            }
        }
        pickCount[roundId][msg.sender] += uint8(n);

        if (!roundJoined[roundId][msg.sender]) {
            roundJoined[roundId][msg.sender] = true;
            r.playerCount += 1;
            if (r.playerCount == 1) {
                r.soloPlayer = msg.sender;
            } else if (r.playerCount >= 2) {
                r.soloPlayer = address(0);
            }
        }

        uint256 cost = n * uint256(multiplier) * TICKET_PRICE;
        r.pot += cost;
        r.deposited += cost;
        r.ticketCount += newTickets;
        totalVolume += cost;
        depositedOf[msg.sender] += cost;
        roundDepositedOf[roundId][msg.sender] += cost;

        usdc.safeTransferFrom(msg.sender, address(this), cost);
        _assertSolvent();
        emit Entered(roundId, msg.sender, numbers, multiplier, cost);
        emit VolumeRecorded(roundId, msg.sender, cost, totalVolume);
    }

    function soloExit() external nonReentrant whenNotPaused {
        uint256 roundId = currentRoundId;
        Round storage r = rounds[roundId];
        if (r.status != Status.Open) revert WrongStatus();
        if (r.playerCount != 1 || r.soloPlayer != msg.sender) revert NotSolo();
        _cancelSoloRound(roundId, msg.sender);
    }

    function closeRound() external nonReentrant whenNotPaused {
        Round storage r = rounds[currentRoundId];
        if (r.status != Status.Open) revert WrongStatus();
        if (block.timestamp < r.endsAt) revert RoundLive();

        if (r.playerCount == 0) {
            uint256 carry = r.pot;
            r.status = Status.Settled;
            emit RoundClosedEmpty(currentRoundId, carry);
            _openRound(carry);
            _assertSolvent();
            return;
        }

        if (r.playerCount == 1) {
            _cancelSoloRound(currentRoundId, r.soloPlayer);
            return;
        }

        revert NeedsDraw();
    }

    function draw() external nonReentrant whenNotPaused {
        Round storage r = rounds[currentRoundId];
        if (r.status != Status.Open) revert WrongStatus();
        if (block.timestamp < r.endsAt) revert RoundLive();
        if (r.handlePublished) revert AlreadyPublished();
        if (r.playerCount < 2) revert NeedsDraw();

        r.status = Status.Drawing;
        r.handlePublished = true;

        euint8 winning = _drawUniformWinning();
        r.encryptedWinning = winning;
        FHE.allowThis(winning);
        FHE.makePubliclyDecryptable(winning);

        emit Drawn(currentRoundId, FHE.toBytes32(winning));
    }

    function settle(
        uint8 winningNumber,
        bytes calldata abiEncodedClearValue,
        bytes calldata decryptionProof
    ) external nonReentrant whenNotPaused {
        Round storage r = rounds[currentRoundId];
        if (r.status != Status.Drawing) revert WrongStatus();
        if (!r.handlePublished || !FHE.isInitialized(r.encryptedWinning)) revert WrongStatus();
        if (winningNumber == 0 || winningNumber > NUMBER_COUNT) revert BadWinning();
        if (decryptionProof.length == 0 || abiEncodedClearValue.length == 0) revert EmptyProof();

        bytes32[] memory cts = new bytes32[](1);
        cts[0] = FHE.toBytes32(r.encryptedWinning);
        FHE.checkSignatures(cts, abiEncodedClearValue, decryptionProof);

        uint8 decoded = abi.decode(abiEncodedClearValue, (uint8));
        if (decoded != winningNumber) revert BadWinning();

        r.winningNumber = winningNumber;
        address[] storage winners = seats[currentRoundId][winningNumber];
        r.winnerCount = uint32(winners.length);

        if (winners.length == 0) {
            uint256 carry = r.pot;
            r.status = Status.Settled;
            emit Settled(currentRoundId, winningNumber, 0, 0);
            _openRound(carry);
            _assertSolvent();
            return;
        }

        uint256 houseCut = (r.pot * HOUSE_BPS) / 10_000;
        r.houseCut = houseCut;
        r.prize = r.pot - houseCut;
        r.share = r.prize / winners.length;

        // House cut is reserved in houseFeePending — never mixed into player pending[house].
        _creditHouse(houseCut);

        uint256 share = r.share;
        for (uint256 i; i < winners.length; ++i) {
            _credit(winners[i], share);
        }
        uint256 paid = share * winners.length;
        if (r.prize > paid) {
            // Rounding dust stays with the house fee bucket (full pot accounted).
            _creditHouse(r.prize - paid);
        }

        // Accounting check: every wei of this pot is now in totalPending (fees + prizes).
        // unallocated() for the new round is 0 until rollover opens with a carry.
        r.status = Status.Settled;
        emit Settled(currentRoundId, winningNumber, r.prize, houseCut);
        _openRound(0);
        _assertSolvent();
    }

    /// @notice Players (and house-as-player) withdraw personal `pending` winnings.
    function claim() external nonReentrant whenNotPaused {
        uint256 amount = pending[msg.sender];
        if (amount == 0) revert NothingToClaim();
        pending[msg.sender] = 0;
        totalPending -= amount;
        usdc.safeTransfer(msg.sender, amount);
        _assertSolvent();
        emit Claimed(msg.sender, amount);
    }

    /// @notice House withdraws accrued fee cut only (not player winnings on the house wallet).
    function claimHouseFees() external nonReentrant onlyHouse whenNotPaused {
        uint256 amount = houseFeePending;
        if (amount == 0) revert NothingToClaim();
        houseFeePending = 0;
        totalPending -= amount;
        totalHouseWithdrawn += amount;
        usdc.safeTransfer(house, amount);
        _assertSolvent();
        emit HouseFeesClaimed(house, amount, totalHouseWithdrawn);
    }

    /// @notice Pull accidental surplus USDC (transfers into the pool that are not pot/pending).
    function skimSurplus() external nonReentrant onlyHouse whenNotPaused {
        uint256 need = totalPending + unallocated();
        uint256 bal = usdc.balanceOf(address(this));
        if (bal <= need) revert NoSurplus();
        uint256 surplus = bal - need;
        usdc.safeTransfer(house, surplus);
        _assertSolvent();
        emit SurplusSkimmed(house, surplus);
    }

    function encryptedWinningHandle(uint256 roundId) external view returns (bytes32) {
        Round storage r = rounds[roundId];
        if (!r.handlePublished || !FHE.isInitialized(r.encryptedWinning)) {
            return bytes32(0);
        }
        return FHE.toBytes32(r.encryptedWinning);
    }

    function seatsOn(uint256 roundId, uint8 number) external view returns (address[] memory) {
        return seats[roundId][number];
    }

    function getRound(
        uint256 roundId
    )
        external
        view
        returns (
            uint64 endsAt,
            uint8 status,
            uint8 winningNumber,
            uint256 pot,
            uint256 deposited,
            uint256 prize,
            uint32 ticketCount,
            bytes32 encryptedWinning,
            uint32 playerCount,
            address soloPlayer,
            uint256 houseCut,
            uint32 winnerCount
        )
    {
        Round storage r = rounds[roundId];
        bytes32 handle;
        if (r.handlePublished && FHE.isInitialized(r.encryptedWinning)) {
            handle = FHE.toBytes32(r.encryptedWinning);
        }
        return (
            r.endsAt,
            uint8(r.status),
            r.winningNumber,
            r.pot,
            r.deposited,
            r.prize,
            r.ticketCount,
            handle,
            r.playerCount,
            r.soloPlayer,
            r.houseCut,
            r.winnerCount
        );
    }

    function roundDepositOf(address player) external view returns (uint256) {
        return roundDepositedOf[currentRoundId][player];
    }

    function getVolume()
        external
        view
        returns (uint256 lifetime, uint256 currentDeposited, uint256 currentPot)
    {
        Round storage r = rounds[currentRoundId];
        return (totalVolume, r.deposited, r.pot);
    }

    /// @notice House treasury snapshot — O(1), no log scanning.
    function getHouseStats()
        external
        view
        returns (uint256 feesAllTime, uint256 feePending, uint256 withdrawn)
    {
        return (totalHouseFees, houseFeePending, totalHouseWithdrawn);
    }

    /// @notice Reserved USDC that must stay in the contract.
    function reserved() public view returns (uint256) {
        return totalPending + unallocated();
    }

    function isSolvent() external view returns (bool) {
        return usdc.balanceOf(address(this)) >= reserved();
    }

    function unallocated() public view returns (uint256) {
        Round storage r = rounds[currentRoundId];
        if (r.status == Status.Open || r.status == Status.Drawing) {
            return r.pot;
        }
        return 0;
    }

    function _drawUniformWinning() private returns (euint8 winning) {
        euint8 r0 = FHE.randEuint8(64);
        euint8 r1 = FHE.randEuint8(64);
        euint8 r2 = FHE.randEuint8(64);
        euint8 r3 = FHE.randEuint8(64);

        euint8 c0 = FHE.add(FHE.rem(r0, uint8(30)), FHE.asEuint8(1));
        euint8 c1 = FHE.add(FHE.rem(r1, uint8(30)), FHE.asEuint8(1));
        euint8 c2 = FHE.add(FHE.rem(r2, uint8(30)), FHE.asEuint8(1));
        euint8 c3 = FHE.add(FHE.rem(r3, uint8(30)), FHE.asEuint8(1));

        ebool v0 = FHE.lt(r0, FHE.asEuint8(60));
        ebool v1 = FHE.lt(r1, FHE.asEuint8(60));
        ebool v2 = FHE.lt(r2, FHE.asEuint8(60));

        winning = c3;
        winning = FHE.select(v2, c2, winning);
        winning = FHE.select(v1, c1, winning);
        winning = FHE.select(v0, c0, winning);
    }

    function _credit(address to, uint256 amount) internal {
        if (amount == 0) return;
        pending[to] += amount;
        totalPending += amount;
    }

    function _creditHouse(uint256 amount) internal {
        if (amount == 0) return;
        houseFeePending += amount;
        totalHouseFees += amount;
        totalPending += amount;
    }

    function _assertSolvent() internal view {
        if (usdc.balanceOf(address(this)) < reserved()) revert Insolvency();
    }

    function _setHouse(address next) internal {
        if (next == address(0) || next == address(this)) revert InvalidHouse();
        house = next;
    }

    function _setRoundDuration(uint64 next) internal {
        if (next < MIN_ROUND_DURATION || next > MAX_ROUND_DURATION) revert BadDuration();
        roundDuration = next;
        emit RoundDurationUpdated(next);
    }

    function _cancelSoloRound(uint256 roundId, address player) internal {
        Round storage r = rounds[roundId];
        uint256 refund = roundDepositedOf[roundId][player];
        if (refund == 0) revert NothingToRefund();
        if (refund > r.pot) revert Insolvency();

        roundDepositedOf[roundId][player] = 0;
        if (depositedOf[player] >= refund) depositedOf[player] -= refund;

        // Keep any prior rollover that was sitting in this pot — do not open(0) and strand it.
        r.pot -= refund;
        uint256 carry = r.pot;
        r.pot = 0;
        r.deposited -= refund;
        r.status = Status.Settled;

        usdc.safeTransfer(player, refund);
        emit SoloExited(roundId, player, refund);
        _openRound(carry);
        _assertSolvent();
    }

    function _openRound(uint256 rollover) internal {
        currentRoundId += 1;
        Round storage r = rounds[currentRoundId];
        r.endsAt = uint64(block.timestamp + roundDuration);
        r.status = Status.Open;
        r.pot = rollover;
        emit RoundOpened(currentRoundId, r.endsAt, rollover);
    }
}
