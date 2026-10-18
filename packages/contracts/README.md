# Nexus contracts

Solidity 0.8.24 contracts for NEX mining, impact treasury, and quarterly team vesting.

## Commands

```bash
forge build
forge test -vvv
forge coverage --ir-minimum --report summary
```

## Testnet deployment

`script/Deploy.s.sol` accepts only Polygon Amoy (`chainId 80002`). Copy `.env.example` to an ignored `.env`, provide an Amoy deployment key and recipient addresses, then run:

```bash
forge script script/Deploy.s.sol:Deploy --rpc-url $POLYGON_AMOY_RPC_URL --broadcast
```

Never commit a private key. This package is testnet-only and does not support mainnet deployment.

## MilestoneAnchor (quiz-chain ↔ Amoy)

`src/MilestoneAnchor.sol` เก็บแฮชไมล์สโตนของ quiz-chain (ทุก 1,000 บล็อก) ลง Amoy:

- `recordMilestone(blockHeight, milestoneHash, spanFromBlockHash, spanToBlockHash, spanBlocks, totalCumulativeWork)` — เฉพาะ owner (wallet ของโหนด), 1 รายการต่อความสูง (`AlreadyAnchored` ทำให้ส่งซ้ำได้อย่างปลอดภัย)
- ผูกกับ Amoy เท่านั้น: constructor revert ถ้า chainId ≠ 80002 และ emit `MilestoneAnchored` ให้ indexer/explorer ติดตาม
- มี `Ownable2Step` + `Pausable` ตามกฎความปลอดภัยของโปรเจ็กต์

Deploy เฉพาะไมล์สโตนแองเคอร์ (แยกจากชุด tokenomics):

```bash
cd packages/contracts
cp .env.example .env   # ใส่ PRIVATE_KEY (wallet กระเป๋าเดียวกับที่โหนดใช้ anchor)
forge script script/DeployMilestoneAnchor.s.sol:DeployMilestoneAnchor --rpc-url $POLYGON_AMOY_RPC_URL --broadcast
# คัดลอก address ที่พิมพ์ออกมาไปวางใน ANCHOR_CONTRACT_ADDRESS ของ packages/backend
```

ทดสอบ: `forge test -vvv --match-contract MilestoneAnchorTest` (ต้องมี forge ติดตั้ง; ชุดเทสต์อยู่ที่ `test/MilestoneAnchor.t.sol`)

> หมายเหตุ: บางเครื่องยังไม่มี foundry — คอนแทร็กนี้คอมไพล์ผ่านแล้วด้วย solc 0.8.24 (standard-JSON, viaIR + optimizer) ให้ bytecode สมบูรณ์
