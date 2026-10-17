# BUGHUNT PROMPT — ล่าบัก + ช่องโหว่ ก่อน Mainnet

> บันทึก 2026-10-17 · ใช้กับ AI team (แยก 5 ตัว + verifier) หรือ /team command
> เป้าหมาย: หา "บัก" (ฟังก์ชันผิด) และ "ช่องโหว่" (security/exploit) ทั้งโปรเจกต์ — ก่อน deploy จริงบน Polygon PoS (chainId 137)
> โหมด: **report-only** (อ่าน + รันเทสต์ได้ ห้ามแก้ไฟล์) — fix ทำเป็นรอบแยกหลังรวม findings

---

```text
/team ล่าบัก (bugs) + ช่องโหว่ (vulnerabilities) ทั้งโปรเจกต์ D:\nex3.2 — เป้าหมาย: ก่อน deploy mainnet จริง

[โหมด]
- อ่านโค้ด + รันเทสต์/เครื่องมือได้ — ห้ามแก้/สร้าง/ลบ/commit ไฟล์ (การรันเทสต์ที่เขียนแค่ cache ถือว่าโอเค)
- ห้าม deploy / push / broadcast ธุรกรรม mainnet / หยุด-รีสตาร์ต process ทุกกรณี
- services ที่รันอยู่ (ห้ามแตะ แต่อ่านผ่าน HTTP ได้): quiz node :4100, API :3000, explorer :3001, Expo :8081
- รายงานอย่างเดียว (report-only) — fix จะทำเป็นรอบแยกหลังรวมผล

[เครื่องมือ]
- forge: & "$env:USERPROFILE\.foundry\bin\forge.exe" (รันใน packages/contracts) — build/test ได้
- gates: pnpm typecheck · pnpm lint · test ทุกแพ็กเกจ (root D:\nex3.2)
- เว็บจริง (dev): http://127.0.0.1:3001 — ยิงเช็คผ่าน HTTP ได้

[ขอบเขต — ไล่ทุกไฟล์ ยกเว้น lib/, node_modules, .next, dist, .git]
1. packages/contracts (สำคัญสุด — เงิน/โทเคนอยู่ที่นี่)
   - tokenomics splits: หัก impact 10% ก่อน → 40% winner / 60% pool · เศษเข้า ImpactTreasury · ทุกกรณี "ทุก wei ต้องไม่หาย"
   - เพดาน mint 21M · Genesis 2.1M (block 1–10,000) · halving ทุก 1,000 blocks · reward 1,051 NEX เริ่มต้น
   - commit-reveal: front-run / copy / replay / griefing / commit ค้าง · timestamp dependence
   - จำนวนเต็ม-ปัดเศษ-หารศูนย์ (ไม่มีคนตอบถูก) · access control (Ownable2Step/roles) · pause bypass · reentrancy · gas griefing
   - TeamVesting (13 งวดรายไตรมาส / 4.2M) · ImpactTreasury lifecycle (propose/vote/execute) · QuizQuestionSet caps + reveal · MilestoneAnchor idempotence · chainId guard
   - คุณภาพเทสต์: เทสต์ที่ "ผ่านแต่ไม่ได้ assert อะไรจริง" / edge case ที่ยังไม่ครอบ
2. packages/backend + packages/indexer
   - admin endpoints: auth จริงไหม, timing attack, rate limit · input validation ทุกทาง
   - path traversal (CHAIN_DATA_DIR) · DoS (payload ใหญ่/ลูปยาว) · SSRF (peer URL, AI endpoint)
   - PoW/RNG ของ quiz chain: เดาได้ไหม, fairness, winner selection ถูกบิดได้ไหม
   - verifyChain fail-closed จริงหรือแค่ทฤษฎี · race condition · secret หลุดใน log/error
3. apps/nex32scan
   - XSS/HTML injection จากข้อมูลบนเชน (ข้อความคำถาม/คำตอบถูก render ตรง ๆ ไหม)
   - SSRF/open proxy ผ่าน app/api/[[...path]]/route.ts · open redirect · header config
   - env รั่ว (NEXT_PUBLIC_*) · EXPLORER_RUNTIME_JSON: ถ้าถูกป้อนค่าผิดจะพังหรือเป็นช่องโหว่
4. apps/mobile
   - API key เก็บ SecureStore อย่างเดียว (ห้าม AsyncStorage/plain config/log)
   - memory ห้ามออกจากเครื่อง (ไม่มี sync ขึ้น server) · prompt injection เข้า AI จาก memory records
   - deep link / storage / lifecycle
5. repo + infra
   - กุญแจ/secret ใน git (ปัจจุบัน + history — ยกเว้น 5db18ff ที่รู้แล้ว) · .env hints ผิด · CI workflow
   - สคริปต์อันตราย (รันแล้วทำลายข้อมูล/ยิง mainnet) · dependency ที่ควรตรึง

[รู้แล้ว — ห้ามรายงานซ้ำ] (อ่าน docs/AUDIT_REPORT.md + docs/PROGRESS.md ก่อน)
1. chainId ยังเป็น Amoy 80002 = แผนย้าย mainnet (Phase A) ที่อนุมัติแล้ว กำลังทำ — ไม่ใช่บัก
2. ข้อความ UI/Marketing ที่ยังพูด testnet/Amoy = Phase C — กำลังทำ
3. mobile: TTL/expiry engine ไม่ถูกต่อ + SQLCipher กับ expo-sqlite 57 ยังไม่จริง — รู้แล้ว
4. กุญแจหลุดใน git history (commit 5db18ff) — รู้แล้ว purge+rotate รอเจ้าของ (เจอที่ใหม่ = Critical รายงาน)
5. foundry.toml fs_permissions/remappings — ปิดเคสแล้ว 2026-10-17 (forge build 0, forge test 48/48 ผ่าน)
6. web canonical/hreflang/html lang — รู้แล้ว อยู่ในคิวแก้
→ นอกเหนือจากนี้ เจออะไรรายงานหมด

[รูปแบบรายงาน — ต่อ 1 finding]
[SEVERITY: Critical|High|Medium|Low|Info] [BUG|VULN|HARDENING] AREA — ชื่อเรื่องสั้น
- ตำแหน่ง: file:line (+ state ที่ตรวจ เช่น commit hash)
- หลักฐาน: คำสั่งที่รัน + ผลลัพธ์จริง / โค้ด 3-5 บรรทัดที่ชี้จุด
- ผลกระทบบน mainnet: ใครได้/เสียอะไร เกิดได้จริงแค่ไหน
- วิธีทำซ้ำ (High ขึ้นไปบังคับ): steps/คำสั่ง ให้คนอื่น reproduce ได้
- ข้อเสนอแก้: 1-2 บรรทัด
- ความมั่นใจ: สูง/กลาง/ต่ำ (ต่ำ = ติด [UNVERIFIED] ชัดเจนว่าเป็นการคาดเดา)

[เกณฑ์ severity]
- Critical = เงิน/กุญแจ/การ mint ถูกโจมตีได้จริง, ปลอมบล็อกได้, ยึด admin ได้
- High = เศรษฐกิจระบบเพี้ยน, ข้อมูลผู้ใช้หลุด, bypass กฎ tokenomics
- Medium/Low/Info = ตามลำดับ (แยกให้ชัดระหว่าง "บัก" กับ "ข้อเสนอเสริมความแข็งแรง")

[ท้ายรายงาน]
(ก) ตารางสรุป: จำนวน Critical/High/Medium/Low ต่อ area
(ข) พื้นที่ที่ตรวจแล้ว "ไม่เจอ" (เพื่อรู้ว่าไม่ได้ข้าม)
(ค) พื้นที่ที่ยังไม่ได้ตรวจ + เหตุผล

[กติกาเหล็ก]
- หลักฐานจริงเท่านั้น — ห้ามเดาแล้วรายงานเป็นเรื่องจริง
- เรื่องที่ต้องใช้เชนจริง/เงินจริงทดสอบ → เขียนว่า "ต้องทดสอบบนเชน" อย่าลงมือเอง
- พื้นที่ไหนไม่เกี่ยว → เขียน "ตรวจแล้ว ไม่มีประเด็น"

[แบ่งทีมแนะนำ 5 ตัว + ตัวตรวจ]
- A1 contracts · A2 backend+indexer · A3 web · A4 mobile · A5 repo/infra/secrets
- Verifier 1 ตัว: พยายาม reproduce ทุก finding ระดับ High/Critical แบบอิสระจากคนเขียน — ถ้า reproduce ไม่ได้ให้ตีกลับพร้อมเหตุผล
```

---

> หมายเหตุ: การล่าบัก/ช่องโหว่ในรอบนี้เป็นการตรวจภายใน — **ไม่แทน security audit ของผู้เชี่ยวชาญ/มนุษย์** ที่ AGENTS.md §6/§9 บังคับก่อน deploy mainnet จริง
