from fastapi import FastAPI, APIRouter, HTTPException, Query
from fastapi.responses import StreamingResponse
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any
import uuid
from datetime import datetime, timedelta
import random
import json
import io

# PDF generation
from reportlab.lib.pagesizes import A4
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle
from reportlab.lib.units import cm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont

# AI Integration
from emergentintegrations.llm.chat import LlmChat, UserMessage

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# Emergent LLM Key
EMERGENT_LLM_KEY = os.environ.get('EMERGENT_LLM_KEY', '')

# Create the main app
app = FastAPI()

# Create a router with the /api prefix
api_router = APIRouter(prefix="/api")

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

# ============== CONSTANTS ==============

SUBJECTS = {
    "turkce": {"name": "Türkçe", "questions": 20, "time": 30, "type": "sozel"},
    "inkılap": {"name": "T.C. İnkılap Tarihi ve Atatürkçülük", "questions": 10, "time": 15, "type": "sozel"},
    "din": {"name": "Din Kültürü ve Ahlak Bilgisi", "questions": 10, "time": 15, "type": "sozel"},
    "ingilizce": {"name": "Yabancı Dil (İngilizce)", "questions": 10, "time": 15, "type": "sozel"},
    "matematik": {"name": "Matematik", "questions": 20, "time": 40, "type": "sayisal"},
    "fen": {"name": "Fen Bilimleri", "questions": 20, "time": 40, "type": "sayisal"},
}

DIFFICULTY_LEVELS = ["kolay", "orta", "zor"]

# ============== MODELS ==============

class Question(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    subject: str
    topic: str
    difficulty: str
    question_text: str
    options: Dict[str, str]  # {"A": "...", "B": "...", "C": "...", "D": "..."}
    correct_answer: str
    explanation: Optional[str] = None
    source: str = "demo"  # "demo", "ai", "meb", "external"
    created_at: datetime = Field(default_factory=datetime.utcnow)

class QuestionCreate(BaseModel):
    subject: str
    topic: str
    difficulty: str
    question_text: str
    options: Dict[str, str]
    correct_answer: str
    explanation: Optional[str] = None
    source: str = "demo"

class AIQuestionRequest(BaseModel):
    subject: str
    topic: Optional[str] = None
    difficulty: str = "orta"
    count: int = 5

class User(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    school: Optional[str] = None
    target_school: Optional[str] = None
    target_nets: Dict[str, float] = {}
    daily_question_goal: int = 50
    weekly_exam_goal: int = 2
    notification_settings: Dict[str, Any] = {
        "enabled": True,
        "start_hour": 17,
        "end_hour": 20,
        "frequency": 1,
        "weekdays_only": False
    }
    created_at: datetime = Field(default_factory=datetime.utcnow)
    last_activity: datetime = Field(default_factory=datetime.utcnow)

class UserCreate(BaseModel):
    name: str
    school: Optional[str] = None
    target_school: Optional[str] = None
    target_nets: Dict[str, float] = {}
    daily_question_goal: int = 50
    weekly_exam_goal: int = 2

class UserUpdate(BaseModel):
    name: Optional[str] = None
    school: Optional[str] = None
    target_school: Optional[str] = None
    target_nets: Optional[Dict[str, float]] = None
    daily_question_goal: Optional[int] = None
    weekly_exam_goal: Optional[int] = None
    notification_settings: Optional[Dict[str, Any]] = None

class ExamAnswer(BaseModel):
    question_id: str
    selected_answer: Optional[str] = None
    time_spent: int = 0  # seconds
    marked_for_review: bool = False

class ExamSubmission(BaseModel):
    answers: List[ExamAnswer]
    total_time_spent: int

class Exam(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    user_id: str
    exam_type: str  # "full", "sozel", "sayisal", "quiz", "random"
    subjects: List[str]
    question_ids: List[str]
    total_questions: int
    total_time: int  # minutes
    status: str = "pending"  # "pending", "in_progress", "completed"
    created_at: datetime = Field(default_factory=datetime.utcnow)
    started_at: Optional[datetime] = None
    completed_at: Optional[datetime] = None

class ExamResult(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    exam_id: str
    user_id: str
    answers: List[Dict[str, Any]]
    subject_results: Dict[str, Dict[str, Any]]
    total_correct: int
    total_wrong: int
    total_empty: int
    total_net: float
    total_time_spent: int
    created_at: datetime = Field(default_factory=datetime.utcnow)

class CreateExamRequest(BaseModel):
    user_id: str
    exam_type: str
    subjects: Optional[List[str]] = None
    question_count: Optional[int] = None
    difficulty: Optional[str] = None

class PDFRequest(BaseModel):
    exam_id: str
    include_answers: bool = False
    include_explanations: bool = False

# ============== DEMO DATA SEEDER ==============

DEMO_QUESTIONS = [
    # TÜRKÇE
    {
        "subject": "turkce",
        "topic": "Sözcükte Anlam",
        "difficulty": "kolay",
        "question_text": "Aşağıdaki cümlelerin hangisinde altı çizili sözcük gerçek anlamıyla kullanılmıştır?",
        "options": {
            "A": "Bu iş için çok ter döktü.",
            "B": "Sınavda yüzümüz güldü.",
            "C": "Bardaktaki su çok soğuktu.",
            "D": "Kalbim kırıldı bu sözlerle."
        },
        "correct_answer": "C",
        "explanation": "C seçeneğinde 'soğuk' sözcüğü fiziksel anlamda, yani gerçek anlamıyla kullanılmıştır."
    },
    {
        "subject": "turkce",
        "topic": "Cümle Bilgisi",
        "difficulty": "orta",
        "question_text": "Aşağıdaki cümlelerin hangisi kurallı birleşik cümledir?",
        "options": {
            "A": "Hava güzeldi, dışarı çıktık.",
            "B": "Eve gelince ödevimi yaptım.",
            "C": "Kitabı okudum ve beğendim.",
            "D": "Yarın okula gideceğim."
        },
        "correct_answer": "B",
        "explanation": "B seçeneğinde 'gelince' zarf-fiil eki ile bağlanmış kurallı birleşik cümle vardır."
    },
    {
        "subject": "turkce",
        "topic": "Paragraf",
        "difficulty": "zor",
        "question_text": "Bir paragrafta ana düşünce genellikle hangi cümlede bulunur?",
        "options": {
            "A": "Yalnızca ilk cümlede",
            "B": "Yalnızca son cümlede",
            "C": "Genellikle ilk veya son cümlede",
            "D": "Her zaman ortada"
        },
        "correct_answer": "C",
        "explanation": "Ana düşünce genellikle paragrafın giriş veya sonuç cümlesinde yer alır."
    },
    # MATEMATİK
    {
        "subject": "matematik",
        "topic": "Sayılar",
        "difficulty": "kolay",
        "question_text": "24 sayısının pozitif bölen sayısı kaçtır?",
        "options": {
            "A": "6",
            "B": "8",
            "C": "10",
            "D": "12"
        },
        "correct_answer": "B",
        "explanation": "24 = 2³ × 3¹, bölen sayısı = (3+1) × (1+1) = 8"
    },
    {
        "subject": "matematik",
        "topic": "Geometri",
        "difficulty": "orta",
        "question_text": "Bir üçgenin iç açılarının ölçüleri 3x, 4x ve 5x derece ise en büyük açı kaç derecedir?",
        "options": {
            "A": "60°",
            "B": "75°",
            "C": "80°",
            "D": "90°"
        },
        "correct_answer": "B",
        "explanation": "3x + 4x + 5x = 180° → 12x = 180° → x = 15°. En büyük açı: 5 × 15 = 75°"
    },
    {
        "subject": "matematik",
        "topic": "Cebir",
        "difficulty": "zor",
        "question_text": "x² - 5x + 6 = 0 denkleminin köklerinin toplamı kaçtır?",
        "options": {
            "A": "3",
            "B": "5",
            "C": "6",
            "D": "-5"
        },
        "correct_answer": "B",
        "explanation": "Vieta formüllerine göre köklerin toplamı = -b/a = -(-5)/1 = 5"
    },
    # FEN BİLİMLERİ
    {
        "subject": "fen",
        "topic": "Fizik",
        "difficulty": "kolay",
        "question_text": "Işık hangi ortamda en hızlı yayılır?",
        "options": {
            "A": "Su",
            "B": "Cam",
            "C": "Boşluk",
            "D": "Hava"
        },
        "correct_answer": "C",
        "explanation": "Işık boşlukta en hızlı yayılır (saniyede 300.000 km)."
    },
    {
        "subject": "fen",
        "topic": "Kimya",
        "difficulty": "orta",
        "question_text": "Aşağıdakilerden hangisi bileşiktir?",
        "options": {
            "A": "Oksijen (O₂)",
            "B": "Demir (Fe)",
            "C": "Su (H₂O)",
            "D": "Azot (N₂)"
        },
        "correct_answer": "C",
        "explanation": "Su (H₂O) iki farklı elementten oluşan bir bileşiktir."
    },
    {
        "subject": "fen",
        "topic": "Biyoloji",
        "difficulty": "zor",
        "question_text": "DNA'nın yapısında bulunan azotlu bazlar hangileridir?",
        "options": {
            "A": "Adenin, Guanin, Sitozin, Timin",
            "B": "Adenin, Guanin, Sitozin, Urasil",
            "C": "Adenin, Timin, Urasil, Sitozin",
            "D": "Guanin, Sitozin, Urasil, Timin"
        },
        "correct_answer": "A",
        "explanation": "DNA'da Adenin, Guanin, Sitozin ve Timin bulunur. Urasil RNA'da bulunur."
    },
    # İNKILAP TARİHİ
    {
        "subject": "inkılap",
        "topic": "Kurtuluş Savaşı",
        "difficulty": "kolay",
        "question_text": "Türkiye Büyük Millet Meclisi hangi tarihte açılmıştır?",
        "options": {
            "A": "19 Mayıs 1919",
            "B": "23 Nisan 1920",
            "C": "29 Ekim 1923",
            "D": "30 Ağustos 1922"
        },
        "correct_answer": "B",
        "explanation": "TBMM, 23 Nisan 1920'de Ankara'da açılmıştır."
    },
    {
        "subject": "inkılap",
        "topic": "İnkılaplar",
        "difficulty": "orta",
        "question_text": "Türkiye'de soyadı kullanma zorunluluğu hangi yıl başlamıştır?",
        "options": {
            "A": "1924",
            "B": "1928",
            "C": "1934",
            "D": "1937"
        },
        "correct_answer": "C",
        "explanation": "Soyadı Kanunu 1934 yılında kabul edilmiştir."
    },
    # DİN KÜLTÜRÜ
    {
        "subject": "din",
        "topic": "İslam'ın Şartları",
        "difficulty": "kolay",
        "question_text": "İslam'ın beş şartından biri aşağıdakilerden hangisidir?",
        "options": {
            "A": "Kurban kesmek",
            "B": "Oruç tutmak",
            "C": "Sadaka vermek",
            "D": "Cami yapmak"
        },
        "correct_answer": "B",
        "explanation": "Oruç tutmak İslam'ın beş şartından biridir (Ramazan orucu)."
    },
    {
        "subject": "din",
        "topic": "Peygamberler",
        "difficulty": "orta",
        "question_text": "Kur'an-ı Kerim'de adı geçen peygamber sayısı kaçtır?",
        "options": {
            "A": "15",
            "B": "20",
            "C": "25",
            "D": "30"
        },
        "correct_answer": "C",
        "explanation": "Kur'an-ı Kerim'de 25 peygamberin adı geçmektedir."
    },
    # İNGİLİZCE
    {
        "subject": "ingilizce",
        "topic": "Grammar",
        "difficulty": "kolay",
        "question_text": "Choose the correct option: She _____ to school every day.",
        "options": {
            "A": "go",
            "B": "goes",
            "C": "going",
            "D": "went"
        },
        "correct_answer": "B",
        "explanation": "3. tekil şahıs (She) için Simple Present Tense'de 'goes' kullanılır."
    },
    {
        "subject": "ingilizce",
        "topic": "Vocabulary",
        "difficulty": "orta",
        "question_text": "What is the opposite of 'expensive'?",
        "options": {
            "A": "beautiful",
            "B": "cheap",
            "C": "large",
            "D": "old"
        },
        "correct_answer": "B",
        "explanation": "'Expensive' (pahalı) kelimesinin zıttı 'cheap' (ucuz) kelimesidir."
    },
]

async def seed_demo_questions():
    """Seed the database with demo questions if empty"""
    count = await db.questions.count_documents({})
    if count == 0:
        logger.info("Seeding demo questions...")
        for q in DEMO_QUESTIONS:
            question = Question(**q)
            await db.questions.insert_one(question.dict())
        logger.info(f"Seeded {len(DEMO_QUESTIONS)} demo questions")

# ============== API ENDPOINTS ==============

@api_router.get("/")
async def root():
    return {"message": "LGS Hazırlık API", "version": "1.0.0"}

@api_router.get("/subjects")
async def get_subjects():
    """Get all available subjects with their details"""
    return SUBJECTS

# ============== QUESTIONS ==============

@api_router.get("/questions", response_model=List[Question])
async def get_questions(
    subject: Optional[str] = None,
    topic: Optional[str] = None,
    difficulty: Optional[str] = None,
    limit: int = Query(default=50, le=200)
):
    """Get questions with optional filters"""
    await seed_demo_questions()
    
    query = {}
    if subject:
        query["subject"] = subject
    if topic:
        query["topic"] = topic
    if difficulty:
        query["difficulty"] = difficulty
    
    questions = await db.questions.find(query).limit(limit).to_list(limit)
    return [Question(**q) for q in questions]

@api_router.post("/questions", response_model=Question)
async def create_question(question: QuestionCreate):
    """Create a new question"""
    question_obj = Question(**question.dict())
    await db.questions.insert_one(question_obj.dict())
    return question_obj

@api_router.post("/questions/generate")
async def generate_ai_questions(request: AIQuestionRequest):
    """Generate questions using AI"""
    if not EMERGENT_LLM_KEY:
        raise HTTPException(status_code=500, detail="AI key not configured")
    
    subject_info = SUBJECTS.get(request.subject)
    if not subject_info:
        raise HTTPException(status_code=400, detail="Invalid subject")
    
    topic_text = f" konusu: {request.topic}" if request.topic else ""
    difficulty_text = {
        "kolay": "kolay seviyede (8. sınıf öğrencisi rahatlıkla çözebilmeli)",
        "orta": "orta seviyede (düşünmesi gereken ama çözülebilir)",
        "zor": "zor seviyede (dikkatli düşünme gerektiren, yanıltıcı şıklar içeren)"
    }
    
    prompt = f"""Sen bir LGS (Liselere Geçiş Sistemi) sınav sorusu yazarısın. 
8. sınıf müfredatına uygun, {request.count} adet {subject_info['name']}{topic_text} için {difficulty_text[request.difficulty]} çoktan seçmeli soru üret.

Her soru için:
1. Soru metni (açık ve anlaşılır)
2. 4 şık (A, B, C, D)
3. Doğru cevap
4. Açıklama (kısa ve öz)

JSON formatında yanıt ver:
{{
    "questions": [
        {{
            "question_text": "...",
            "options": {{"A": "...", "B": "...", "C": "...", "D": "..."}},
            "correct_answer": "A/B/C/D",
            "explanation": "...",
            "topic": "..."
        }}
    ]
}}

Sadece JSON döndür, başka açıklama yazma."""

    try:
        chat = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=f"lgs-gen-{uuid.uuid4()}",
            system_message="Sen bir Türk eğitim uzmanısın. LGS sınavı için kaliteli sorular üretiyorsun."
        ).with_model("openai", "gpt-4o")
        
        response = await chat.send_message(UserMessage(text=prompt))
        
        # Parse the JSON response
        response_text = response.strip()
        if response_text.startswith("```json"):
            response_text = response_text[7:]
        if response_text.startswith("```"):
            response_text = response_text[3:]
        if response_text.endswith("```"):
            response_text = response_text[:-3]
        
        data = json.loads(response_text)
        generated_questions = []
        
        for q in data.get("questions", []):
            question_obj = Question(
                subject=request.subject,
                topic=q.get("topic", request.topic or "Genel"),
                difficulty=request.difficulty,
                question_text=q["question_text"],
                options=q["options"],
                correct_answer=q["correct_answer"],
                explanation=q.get("explanation"),
                source="ai"
            )
            await db.questions.insert_one(question_obj.dict())
            generated_questions.append(question_obj)
        
        return {"generated": len(generated_questions), "questions": generated_questions}
    
    except json.JSONDecodeError as e:
        logger.error(f"JSON parse error: {e}")
        raise HTTPException(status_code=500, detail="AI response parsing error")
    except Exception as e:
        logger.error(f"AI generation error: {e}")
        raise HTTPException(status_code=500, detail=str(e))

# ============== USERS ==============

@api_router.post("/users", response_model=User)
async def create_user(user: UserCreate):
    """Create a new user"""
    user_obj = User(**user.dict())
    await db.users.insert_one(user_obj.dict())
    return user_obj

@api_router.get("/users/{user_id}", response_model=User)
async def get_user(user_id: str):
    """Get user by ID"""
    user = await db.users.find_one({"id": user_id})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return User(**user)

@api_router.put("/users/{user_id}", response_model=User)
async def update_user(user_id: str, update: UserUpdate):
    """Update user profile"""
    user = await db.users.find_one({"id": user_id})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    
    update_data = {k: v for k, v in update.dict().items() if v is not None}
    update_data["last_activity"] = datetime.utcnow()
    
    await db.users.update_one({"id": user_id}, {"$set": update_data})
    updated_user = await db.users.find_one({"id": user_id})
    return User(**updated_user)

# ============== EXAMS ==============

@api_router.post("/exams", response_model=Exam)
async def create_exam(request: CreateExamRequest):
    """Create a new exam"""
    await seed_demo_questions()
    
    # Determine subjects and question counts based on exam type
    if request.exam_type == "full":
        # Full LGS exam
        subjects = list(SUBJECTS.keys())
        question_counts = {s: SUBJECTS[s]["questions"] for s in subjects}
        total_time = 155  # 75 + 80 minutes
    elif request.exam_type == "sozel":
        subjects = [s for s in SUBJECTS if SUBJECTS[s]["type"] == "sozel"]
        question_counts = {s: SUBJECTS[s]["questions"] for s in subjects}
        total_time = 75
    elif request.exam_type == "sayisal":
        subjects = [s for s in SUBJECTS if SUBJECTS[s]["type"] == "sayisal"]
        question_counts = {s: SUBJECTS[s]["questions"] for s in subjects}
        total_time = 80
    elif request.exam_type == "quiz":
        if not request.subjects:
            raise HTTPException(status_code=400, detail="Subjects required for quiz")
        subjects = request.subjects
        question_counts = {s: SUBJECTS[s]["questions"] for s in subjects}
        total_time = sum(SUBJECTS[s]["time"] for s in subjects)
    elif request.exam_type == "random":
        if not request.subjects or not request.question_count:
            raise HTTPException(status_code=400, detail="Subjects and question_count required for random")
        subjects = request.subjects
        # Distribute questions evenly
        per_subject = request.question_count // len(subjects)
        question_counts = {s: per_subject for s in subjects}
        # Calculate time based on subject types
        time_per_q = {s: 2 if SUBJECTS[s]["type"] == "sayisal" else 1.5 for s in subjects}
        total_time = int(sum(question_counts[s] * time_per_q[s] for s in subjects))
    else:
        raise HTTPException(status_code=400, detail="Invalid exam type")
    
    # Get questions for each subject
    question_ids = []
    for subject in subjects:
        count = question_counts.get(subject, 10)
        
        # Build query
        query = {"subject": subject}
        if request.difficulty:
            query["difficulty"] = request.difficulty
        
        # Get questions
        questions = await db.questions.find(query).to_list(count * 3)
        
        if len(questions) < count:
            # Not enough questions, use what we have
            selected = questions
        else:
            selected = random.sample(questions, count)
        
        question_ids.extend([q["id"] for q in selected])
    
    # Shuffle questions for random type
    if request.exam_type == "random":
        random.shuffle(question_ids)
    
    exam = Exam(
        user_id=request.user_id,
        exam_type=request.exam_type,
        subjects=subjects,
        question_ids=question_ids,
        total_questions=len(question_ids),
        total_time=total_time
    )
    
    await db.exams.insert_one(exam.dict())
    return exam

@api_router.get("/exams/{exam_id}")
async def get_exam(exam_id: str):
    """Get exam with questions"""
    exam = await db.exams.find_one({"id": exam_id})
    if not exam:
        raise HTTPException(status_code=404, detail="Exam not found")
    
    # Get questions
    questions = await db.questions.find({"id": {"$in": exam["question_ids"]}}).to_list(200)
    
    # Create a map for ordering
    question_map = {q["id"]: q for q in questions}
    ordered_questions = [question_map[qid] for qid in exam["question_ids"] if qid in question_map]
    
    return {
        "exam": Exam(**exam),
        "questions": [Question(**q) for q in ordered_questions]
    }

@api_router.post("/exams/{exam_id}/start")
async def start_exam(exam_id: str):
    """Start an exam"""
    exam = await db.exams.find_one({"id": exam_id})
    if not exam:
        raise HTTPException(status_code=404, detail="Exam not found")
    
    await db.exams.update_one(
        {"id": exam_id},
        {"$set": {"status": "in_progress", "started_at": datetime.utcnow()}}
    )
    
    return {"message": "Exam started", "started_at": datetime.utcnow()}

@api_router.post("/exams/{exam_id}/submit", response_model=ExamResult)
async def submit_exam(exam_id: str, submission: ExamSubmission):
    """Submit exam answers and calculate results"""
    exam = await db.exams.find_one({"id": exam_id})
    if not exam:
        raise HTTPException(status_code=404, detail="Exam not found")
    
    # Get questions
    questions = await db.questions.find({"id": {"$in": exam["question_ids"]}}).to_list(200)
    question_map = {q["id"]: q for q in questions}
    
    # Calculate results
    total_correct = 0
    total_wrong = 0
    total_empty = 0
    
    subject_results = {}
    answer_details = []
    
    for answer in submission.answers:
        question = question_map.get(answer.question_id)
        if not question:
            continue
        
        subject = question["subject"]
        if subject not in subject_results:
            subject_results[subject] = {"correct": 0, "wrong": 0, "empty": 0, "net": 0}
        
        is_correct = None
        if answer.selected_answer is None:
            total_empty += 1
            subject_results[subject]["empty"] += 1
        elif answer.selected_answer == question["correct_answer"]:
            total_correct += 1
            subject_results[subject]["correct"] += 1
            is_correct = True
        else:
            total_wrong += 1
            subject_results[subject]["wrong"] += 1
            is_correct = False
        
        answer_details.append({
            "question_id": answer.question_id,
            "selected_answer": answer.selected_answer,
            "correct_answer": question["correct_answer"],
            "is_correct": is_correct,
            "time_spent": answer.time_spent,
            "subject": subject
        })
    
    # Calculate nets (correct - wrong/3)
    total_net = total_correct - (total_wrong / 3)
    for subject in subject_results:
        sr = subject_results[subject]
        sr["net"] = sr["correct"] - (sr["wrong"] / 3)
    
    # Create result
    result = ExamResult(
        exam_id=exam_id,
        user_id=exam["user_id"],
        answers=answer_details,
        subject_results=subject_results,
        total_correct=total_correct,
        total_wrong=total_wrong,
        total_empty=total_empty,
        total_net=round(total_net, 2),
        total_time_spent=submission.total_time_spent
    )
    
    await db.exam_results.insert_one(result.dict())
    
    # Update exam status
    await db.exams.update_one(
        {"id": exam_id},
        {"$set": {"status": "completed", "completed_at": datetime.utcnow()}}
    )
    
    return result

@api_router.get("/exams/{exam_id}/result", response_model=ExamResult)
async def get_exam_result(exam_id: str):
    """Get exam result"""
    result = await db.exam_results.find_one({"exam_id": exam_id})
    if not result:
        raise HTTPException(status_code=404, detail="Result not found")
    return ExamResult(**result)

# ============== STATISTICS ==============

@api_router.get("/stats/{user_id}")
async def get_user_stats(user_id: str):
    """Get user statistics"""
    # Get all results for user
    results = await db.exam_results.find({"user_id": user_id}).to_list(1000)
    
    if not results:
        return {
            "total_exams": 0,
            "total_questions": 0,
            "average_net": 0,
            "subject_stats": {},
            "recent_results": [],
            "progress": []
        }
    
    # Calculate stats
    total_exams = len(results)
    total_questions = sum(len(r["answers"]) for r in results)
    average_net = sum(r["total_net"] for r in results) / total_exams
    
    # Subject aggregation
    subject_stats = {}
    for result in results:
        for subject, stats in result["subject_results"].items():
            if subject not in subject_stats:
                subject_stats[subject] = {"correct": 0, "wrong": 0, "empty": 0, "total_net": 0, "count": 0}
            subject_stats[subject]["correct"] += stats["correct"]
            subject_stats[subject]["wrong"] += stats["wrong"]
            subject_stats[subject]["empty"] += stats["empty"]
            subject_stats[subject]["total_net"] += stats["net"]
            subject_stats[subject]["count"] += 1
    
    # Calculate averages
    for subject in subject_stats:
        ss = subject_stats[subject]
        ss["average_net"] = round(ss["total_net"] / ss["count"], 2) if ss["count"] > 0 else 0
    
    # Recent results (last 10)
    recent_results = sorted(results, key=lambda x: x["created_at"], reverse=True)[:10]
    
    # Progress over time
    progress = []
    for result in sorted(results, key=lambda x: x["created_at"]):
        progress.append({
            "date": result["created_at"].isoformat(),
            "net": result["total_net"],
            "exam_id": result["exam_id"]
        })
    
    return {
        "total_exams": total_exams,
        "total_questions": total_questions,
        "average_net": round(average_net, 2),
        "subject_stats": subject_stats,
        "recent_results": [{
            "id": r["id"],
            "exam_id": r["exam_id"],
            "total_net": r["total_net"],
            "total_correct": r["total_correct"],
            "total_wrong": r["total_wrong"],
            "total_empty": r["total_empty"],
            "created_at": r["created_at"].isoformat()
        } for r in recent_results],
        "progress": progress
    }

# ============== PDF GENERATION ==============

@api_router.post("/pdf/generate")
async def generate_pdf(request: PDFRequest):
    """Generate PDF for an exam"""
    exam_data = await get_exam(request.exam_id)
    exam = exam_data["exam"]
    questions = exam_data["questions"]
    
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(buffer, pagesize=A4, rightMargin=2*cm, leftMargin=2*cm, topMargin=2*cm, bottomMargin=2*cm)
    
    styles = getSampleStyleSheet()
    title_style = ParagraphStyle('Title', parent=styles['Heading1'], fontSize=16, spaceAfter=20, alignment=1)
    question_style = ParagraphStyle('Question', parent=styles['Normal'], fontSize=11, spaceAfter=10, leading=14)
    option_style = ParagraphStyle('Option', parent=styles['Normal'], fontSize=10, leftIndent=20, spaceAfter=5)
    
    story = []
    
    # Title
    exam_type_names = {
        "full": "Tam Deneme Sınavı",
        "sozel": "Sözel Oturum",
        "sayisal": "Sayısal Oturum",
        "quiz": "Quiz",
        "random": "Rastgele Sınav"
    }
    title = f"LGS Hazırlık - {exam_type_names.get(exam.exam_type, 'Sınav')}"
    story.append(Paragraph(title, title_style))
    story.append(Paragraph(f"Tarih: {datetime.now().strftime('%d/%m/%Y')}", styles['Normal']))
    story.append(Paragraph(f"Toplam Soru: {len(questions)} | Süre: {exam.total_time} dakika", styles['Normal']))
    story.append(Spacer(1, 20))
    
    # Questions
    for i, q in enumerate(questions, 1):
        story.append(Paragraph(f"<b>Soru {i}:</b> {q.question_text}", question_style))
        for opt_key in ['A', 'B', 'C', 'D']:
            story.append(Paragraph(f"{opt_key}) {q.options.get(opt_key, '')}", option_style))
        story.append(Spacer(1, 15))
    
    # Answer key (if requested)
    if request.include_answers:
        story.append(Spacer(1, 30))
        story.append(Paragraph("<b>CEVAP ANAHTARI</b>", title_style))
        
        answer_data = [[f"S{i+1}: {q.correct_answer}" for i, q in enumerate(questions[j:j+5])] 
                       for j in range(0, len(questions), 5)]
        
        if answer_data:
            answer_table = Table(answer_data, colWidths=[3*cm]*5)
            answer_table.setStyle(TableStyle([
                ('GRID', (0, 0), (-1, -1), 0.5, colors.black),
                ('FONTSIZE', (0, 0), (-1, -1), 10),
                ('ALIGN', (0, 0), (-1, -1), 'CENTER'),
                ('PADDING', (0, 0), (-1, -1), 5),
            ]))
            story.append(answer_table)
    
    # Explanations (if requested)
    if request.include_explanations:
        story.append(Spacer(1, 30))
        story.append(Paragraph("<b>AÇIKLAMALAR</b>", title_style))
        for i, q in enumerate(questions, 1):
            if q.explanation:
                story.append(Paragraph(f"<b>S{i}:</b> {q.explanation}", question_style))
    
    doc.build(story)
    buffer.seek(0)
    
    return StreamingResponse(
        buffer,
        media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename=lgs_sinav_{exam.id[:8]}.pdf"}
    )

# ============== NOTIFICATIONS ==============

@api_router.get("/notifications/check/{user_id}")
async def check_notifications(user_id: str):
    """Check if user should receive a notification"""
    user = await db.users.find_one({"id": user_id})
    if not user:
        return {"should_notify": False}
    
    settings = user.get("notification_settings", {})
    if not settings.get("enabled", False):
        return {"should_notify": False}
    
    now = datetime.utcnow()
    current_hour = now.hour
    
    # Check time window
    start_hour = settings.get("start_hour", 17)
    end_hour = settings.get("end_hour", 20)
    
    if not (start_hour <= current_hour < end_hour):
        return {"should_notify": False}
    
    # Check weekday setting
    if settings.get("weekdays_only", False) and now.weekday() >= 5:
        return {"should_notify": False}
    
    # Calculate days since last activity
    last_activity = user.get("last_activity", now)
    days_inactive = (now - last_activity).days
    
    # Get recent exam count
    week_ago = now - timedelta(days=7)
    recent_exams = await db.exam_results.count_documents({
        "user_id": user_id,
        "created_at": {"$gte": week_ago}
    })
    
    # Generate appropriate message
    messages = [
        "Bugün deneme sınavına hazır mısın? 🎯",
        "Matematik quizine ne dersin? 📐",
        "Hedefine ulaşmak için bugün çalışalım mı? 💪",
        "LGS'ye bir adım daha yaklaş! 📚",
    ]
    
    if days_inactive >= 3:
        messages = [
            f"Seni {days_inactive} gündür özledik! Geri dönmeye hazır mısın? 😊",
            "Uzun süredir görüşemedik, bugün bir quiz yapalım mı? 🎯"
        ]
    elif recent_exams == 0:
        messages = [
            "Bu hafta henüz deneme yapmadın, hadi başlayalım! 📝",
            "Yeni sorular seni bekliyor! 🌟"
        ]
    
    return {
        "should_notify": True,
        "message": random.choice(messages),
        "days_inactive": days_inactive,
        "recent_exams": recent_exams
    }

# ============== EXAM HISTORY ==============

@api_router.get("/exams/user/{user_id}")
async def get_user_exams(user_id: str, limit: int = 20):
    """Get user's exam history"""
    exams = await db.exams.find({"user_id": user_id}).sort("created_at", -1).limit(limit).to_list(limit)
    
    exam_list = []
    for exam in exams:
        result = await db.exam_results.find_one({"exam_id": exam["id"]})
        exam_list.append({
            "exam": Exam(**exam),
            "result": ExamResult(**result) if result else None
        })
    
    return exam_list

# Include router
app.include_router(api_router)

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.on_event("startup")
async def startup_event():
    await seed_demo_questions()
    logger.info("LGS Hazırlık API started")

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
