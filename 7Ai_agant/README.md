# 7Ai_agant — ห้องทีม AI สำหรับโปรเจกต์ Nexus Architect

ชุดคอนฟิก [OpenCode](https://opencode.ai) สำหรับให้ทีม AI ทำงานบน repo นี้ (root = `D:\nex3.2`)
ประกอบด้วย agent 8 ตัว: 1 หัวหน้าทีม + 6 ห้องเฉพาะทาง + 1 ห้องรวม

> ทุกอย่างในโฟลเดอร์นี้เป็น **เครื่องมือช่วยทำงาน** ไม่ใช่ส่วนหนึ่งของผลิตภัณฑ์ Nexus Architect
> จึงไม่ถูกนับใน `apps/`/`packages/` ตาม AGENTS.md §3

---

## 1. ห้องทั้งหมด

| ห้อง | ไฟล์ | โมเดล | บทบาท |
| --- | --- | --- | --- |
| leader (หัวหน้าทีม) | `.opencode/agents/leader.md` | `gemini-1/gemini-2.5-pro` | วางแผน มอบหมายงาน ตรวจรับ (ไม่แก้ไฟล์เอง) |
| nexus (ห้องรวม) | `.opencode/agents/nexus.md` | `gemini-1/gemini-2.5-pro` | ทีมเดียวจบทุกขั้น + มีบริบท AGENTS.md และคำสั่ง gate ในตัว |
| research | `.opencode/agents/research.md` | `gemini-1/gemini-2.5-pro` | หาข้อเท็จจริงพร้อมแหล่งอ้างอิง (อ่านอย่างเดียว) |
| architect | `.opencode/agents/architect.md` | `gemini-2/gemini-2.5-pro` | สถาปัตยกรรม / ADR (เขียนได้แค่ `docs/`) |
| dev | `.opencode/agents/dev.md` | `gemini-3/gemini-2.5-pro` | เขียนและแก้โค้ด |
| qa | `.opencode/agents/qa.md` | `gemini-4/gemini-3.8-flash` | เขียน/รันเทสต์ หา regression |
| review | `.opencode/agents/review.md` | `nvidia/deepseek-ai/deepseek-v4.1-flash` | ตรวจสอบและความปลอดภัย (อ่านอย่างเดียว) |
| docs | `.opencode/agents/docs.md` | `openrouter/google/gemma-4-31b-it:free` | README / คู่มือ / changelog |

จุดเด่นของ **nexus** เทียบกับ `team.md` แบบเดิม: มันถือกฎของโปรเจกต์ติดตัว (TESTNET ONLY, i18n สองภาษา,
ความลับ, Definition of Done 5 ข้อ) พร้อม **คำสั่ง gate จริง** และ **กับดักที่รู้แล้ว** เช่น
ต้องรัน `world2:generate` ก่อน `test:coverage` ไม่งั้น coverage ตกไป ~72%

---

## 2. ขั้นตอนติดตั้ง (ทำครั้งเดียว)

### 2.1 ติดตั้ง OpenCode CLI
ยังไม่ได้ติดตั้งในเครื่องนี้ (ตรวจแล้ว: `which opencode` ไม่พบ)

```bash
npm install -g opencode-ai
```

### 2.2 เตรียมคีย์
คัดลอก `.env.example` เป็น `.env` แล้วเติมค่าจริง (ไฟล์ `.env` ถูกกันด้วย `.gitignore` ของโฟลเดอร์นี้แล้ว)

```bash
cp .env.example .env
```

ตัวแปรที่ต้องมีชื่อตรงกับ `{env:...}` ใน `opencode.json` — ถ้าตั้งไม่ครบ ค่าจะกลายเป็นสตริงว่างและโมเดลจะเรียกไม่ผ่าน

### 2.3 โหลด env เข้าสภาพแวดล้อมของเชลล์

ระบบไม่ได้อ่าน `.env` ให้อัตโนมัติ — ต้อง export เองก่อนรัน

```bash
# Linux / macOS (หรือ Git Bash)
source .env
```

```powershell
# Windows PowerShell
Get-Content .env | ForEach-Object {
  if ($_ -match '^\s*export\s+([^=]+)=(.*)$') { Set-Item -Path "Env:$($Matches[1])" -Value $Matches[2] }
}
```

---

## 3. วิธีรัน

```bash
cd 7Ai_agant
opencode                 # ใช้ default_agent = leader
```

หรือเลือกห้องตรง ๆ

```bash
opencode --agent nexus     # ห้องรวม (แนะนำเมื่องานต้องจบในรอบเดียว)
opencode --agent review    # ตรวจโค้ดอย่างเดียว
```

---

## 4. สถานะที่ตรวจแล้ว (2026-10-16)

| ตรวจ | ผล |
| --- | --- |
| โฟลเดอร์ agent | ✅ `.opencode/agents/` (พหูพจน์) ตรงกับ docs ปัจจุบันของ OpenCode |
| `opencode.json` | ✅ โครง classic V1 (`provider` + `npm` + `options.apiKey`) ใช้ได้ |
| ชื่อโมเดล gemini | ✅ `gemini-2.5-pro`, `gemini-3.8-flash` ตรงกับ `models-gemini.txt` |
| ชื่อโมเดล NVIDIA | ✅ `deepseek-ai/deepseek-v4.1-flash` ตรงกับ `models-nvidia.txt` |
| ชื่อโมเดล OpenRouter | ✅ `google/gemma-4-31b-it:free` ตรงกับ `models-openrouter.json` |
| หัวหน้าทีมสตาร์ทได้ | ✅ เปลี่ยนไปใช้ `gemini-1` ที่มีคีย์แล้ว (เดิมชี้ `meta/muse-spark-1.3` แต่ไม่มี `META_API_KEY` → สตาร์ทไม่ขึ้น) |
| OpenCode CLI | ❌ ยังไม่ติดตั้ง (ขั้นตอน 2.1) — เป็นขั้นเดียวที่ต้องทำด้วยมือ |

### ทางเลือก: กลับไปใช้ `meta/muse-spark-1.3`
`https://api.meta.ai/v1` เป็น Meta Model API จริงและ OpenAI-compatible — สร้างคีย์ที่
<https://dev.meta.ai> แล้วใส่ `META_API_KEY` จากนั้นแก้บรรทัด `model:` ใน
`leader.md` (และ `nexus.md`) กลับเป็น `meta/muse-spark-1.3`

---

## 5. ความปลอดภัย

- `.gitignore` ของโฟลเดอร์นี้กัน `.env`, `*.key`, `*.pem` และ `models-openrouter.json` (index 3 MB ที่สร้างใหม่ได้)
- ห้าม commit ค่าคีย์จริงทุกกรณี (AGENTS.md §6) — ใช้ `.env.example` เป็นแม่แบบ
- agent ทุกตัวถูกสั่งห้ามแสดง/คัดลอกค่า API key ในรายงาน
- `git push`, `git reset --hard`, `git clean`, `rm -rf` ถูก deny ในทุกห้อง
