# FreelanceMate AI — Next.js + FastAPI + SQLAlchemy + Ollama Setup

## Exact Mac Terminal Commands (Mac M1, 8 GB RAM, ₹0 Local)

### 1. Install Prerequisites (one-time)
1. Install Node.js LTS (for Next.js): `brew install node` (or download from nodejs.org)
2. Install Ollama for Mac (`ollama.com/download/mac`), then pull lightweight 1B model:
   ```bash
   ollama pull llama3.2:1b
   ollama serve
   ```

### 2. Start FastAPI Backend (Port 8000)
```bash
cd /Users/anushka/Desktop/freelancemate-ai/backend
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```
Open Swagger UI: `http://127.0.0.1:8000/docs`

### 3. Run FastAPI Tests
```bash
cd /Users/anushka/Desktop/freelancemate-ai
PYTHONPATH=backend backend/.venv/bin/python -m unittest discover -s tests -v
```

### 4. Start Next.js Frontend (Port 3000)
```bash
cd /Users/anushka/Desktop/freelancemate-ai/frontend
npm install
npm run dev
```
Open `http://localhost:3000`.
