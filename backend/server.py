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
# Sorularda altı çizili kelimeler **kelime** formatında yazılmıştır

DEMO_QUESTIONS = [
    # TÜRKÇE - 20 soru
    {
        "subject": "turkce",
        "topic": "Sözcükte Anlam",
        "difficulty": "kolay",
        "question_text": "Aşağıdaki cümlelerin hangisinde altı çizili sözcük gerçek anlamıyla kullanılmıştır?",
        "options": {
            "A": "Bu iş için çok **ter** döktü.",
            "B": "Sınavda **yüzümüz** güldü.",
            "C": "Bardaktaki su çok **soğuktu**.",
            "D": "**Kalbim** kırıldı bu sözlerle."
        },
        "correct_answer": "C",
        "explanation": "C seçeneğinde 'soğuk' sözcüğü fiziksel sıcaklık anlamında, yani gerçek anlamıyla kullanılmıştır. Diğer seçeneklerde sözcükler mecaz anlamda kullanılmıştır: A'da 'ter dökmek' çok çalışmak, B'de 'yüzü gülmek' mutlu olmak, D'de 'kalbi kırılmak' üzülmek anlamındadır."
    },
    {
        "subject": "turkce",
        "topic": "Sözcükte Anlam",
        "difficulty": "kolay",
        "question_text": "Aşağıdaki cümlelerin hangisinde altı çizili sözcük mecaz anlamıyla kullanılmıştır?",
        "options": {
            "A": "Bahçedeki **ağaç** meyve verdi.",
            "B": "**Ayağına** taş değdi.",
            "C": "Bu kitap çok **ağır** geldi bana.",
            "D": "Masanın üstündeki **bardak** kırıldı."
        },
        "correct_answer": "C",
        "explanation": "C seçeneğinde 'ağır' sözcüğü fiziksel ağırlık değil, 'anlaşılması zor' anlamında mecaz olarak kullanılmıştır."
    },
    {
        "subject": "turkce",
        "topic": "Cümle Bilgisi",
        "difficulty": "orta",
        "question_text": "Aşağıdaki cümlelerin hangisi kurallı birleşik cümledir?",
        "options": {
            "A": "Hava güzeldi, dışarı çıktık.",
            "B": "Eve **gelince** ödevimi yaptım.",
            "C": "Kitabı okudum ve beğendim.",
            "D": "Yarın okula gideceğim."
        },
        "correct_answer": "B",
        "explanation": "B seçeneğinde 'gelince' zarf-fiil eki ile yan cümle oluşturulmuş ve ana cümleye bağlanmıştır. Bu kurallı birleşik cümle yapısıdır."
    },
    {
        "subject": "turkce",
        "topic": "Cümle Bilgisi",
        "difficulty": "orta",
        "question_text": "Aşağıdaki cümlelerin hangisinde özne-yüklem uyumsuzluğu vardır?",
        "options": {
            "A": "Çocuklar parkta oynuyor.",
            "B": "Öğretmenler toplantıya katıldı.",
            "C": "Annem ve babam evde.",
            "D": "Kuşlar gökyüzünde uçuyor."
        },
        "correct_answer": "B",
        "explanation": "B seçeneğinde özne 'öğretmenler' çoğul olmasına rağmen yüklem 'katıldı' tekil kullanılmıştır. Doğrusu 'katıldılar' olmalıydı."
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
        "explanation": "Ana düşünce genellikle paragrafın giriş cümlesinde (tümdengelim) veya sonuç cümlesinde (tümevarım) yer alır."
    },
    {
        "subject": "turkce",
        "topic": "Yazım Kuralları",
        "difficulty": "kolay",
        "question_text": "Aşağıdaki cümlelerin hangisinde yazım yanlışı vardır?",
        "options": {
            "A": "Dün akşam sinemaya gittik.",
            "B": "Her şey yolunda gidiyor.",
            "C": "Bugün hava oldukca güzel.",
            "D": "Öğretmenim beni çağırdı."
        },
        "correct_answer": "C",
        "explanation": "'Oldukça' kelimesi 'oldukca' şeklinde yazılmaz. Doğru yazım 'oldukça' şeklindedir."
    },
    {
        "subject": "turkce",
        "topic": "Noktalama",
        "difficulty": "orta",
        "question_text": "Aşağıdaki cümlelerin hangisinde virgül (,) yanlış kullanılmıştır?",
        "options": {
            "A": "Ali, Ayşe ve Mehmet geldi.",
            "B": "Evde, okulda, sokakta her yerde kitap okurum.",
            "C": "Dün, akşam, eve, geldim.",
            "D": "Güzel, zeki ve çalışkan bir öğrenci."
        },
        "correct_answer": "C",
        "explanation": "C seçeneğinde gereksiz virgüller kullanılmıştır. Doğrusu: 'Dün akşam eve geldim.' şeklinde olmalıdır."
    },
    {
        "subject": "turkce",
        "topic": "Fiiller",
        "difficulty": "orta",
        "question_text": "Aşağıdaki cümlelerin hangisinde fiil geçişli olarak kullanılmıştır?",
        "options": {
            "A": "Çocuk parkta koşuyor.",
            "B": "Öğrenci **kitap** okuyor.",
            "C": "Güneş doğuyor.",
            "D": "Bebek uyuyor."
        },
        "correct_answer": "B",
        "explanation": "B seçeneğinde 'okumak' fiili 'kitap' nesnesini almış, yani geçişli olarak kullanılmıştır."
    },
    {
        "subject": "turkce",
        "topic": "Sözcük Türleri",
        "difficulty": "kolay",
        "question_text": "Aşağıdaki sözcüklerden hangisi sıfattır?",
        "options": {
            "A": "Koşmak",
            "B": "Güzel",
            "C": "Hızla",
            "D": "Masa"
        },
        "correct_answer": "B",
        "explanation": "'Güzel' bir sıfattır çünkü varlıkların niteliklerini belirtir. 'Koşmak' fiil, 'hızla' zarf, 'masa' isimdir."
    },
    {
        "subject": "turkce",
        "topic": "Eş Anlamlı Sözcükler",
        "difficulty": "kolay",
        "question_text": "'Cesur' sözcüğünün eş anlamlısı aşağıdakilerden hangisidir?",
        "options": {
            "A": "Korkak",
            "B": "Yiğit",
            "C": "Tembel",
            "D": "Sessiz"
        },
        "correct_answer": "B",
        "explanation": "'Cesur' ve 'yiğit' sözcükleri eş anlamlıdır, her ikisi de 'korkusuz, gözüpek' anlamına gelir."
    },
    # MATEMATİK - 20 soru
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
        "explanation": "24 = 2³ × 3¹ olduğundan bölen sayısı = (3+1) × (1+1) = 4 × 2 = 8'dir. Bölenler: 1, 2, 3, 4, 6, 8, 12, 24"
    },
    {
        "subject": "matematik",
        "topic": "Sayılar",
        "difficulty": "kolay",
        "question_text": "36'nın karekökü kaçtır?",
        "options": {
            "A": "4",
            "B": "5",
            "C": "6",
            "D": "7"
        },
        "correct_answer": "C",
        "explanation": "√36 = 6 çünkü 6 × 6 = 36"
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
        "explanation": "Üçgenin iç açıları toplamı 180°'dir. 3x + 4x + 5x = 180° → 12x = 180° → x = 15°. En büyük açı: 5 × 15 = 75°"
    },
    {
        "subject": "matematik",
        "topic": "Geometri",
        "difficulty": "orta",
        "question_text": "Bir dikdörtgenin uzun kenarı 8 cm, kısa kenarı 6 cm ise köşegen uzunluğu kaç cm'dir?",
        "options": {
            "A": "8",
            "B": "10",
            "C": "12",
            "D": "14"
        },
        "correct_answer": "B",
        "explanation": "Pisagor teoremi: d² = 8² + 6² = 64 + 36 = 100 → d = 10 cm"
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
        "explanation": "Vieta formüllerine göre ax² + bx + c = 0 denkleminde köklerin toplamı = -b/a'dır. Burada: -(-5)/1 = 5"
    },
    {
        "subject": "matematik",
        "topic": "Cebir",
        "difficulty": "orta",
        "question_text": "2x + 5 = 13 denkleminde x kaçtır?",
        "options": {
            "A": "3",
            "B": "4",
            "C": "5",
            "D": "6"
        },
        "correct_answer": "B",
        "explanation": "2x + 5 = 13 → 2x = 13 - 5 → 2x = 8 → x = 4"
    },
    {
        "subject": "matematik",
        "topic": "Yüzde",
        "difficulty": "kolay",
        "question_text": "200'ün %25'i kaçtır?",
        "options": {
            "A": "25",
            "B": "50",
            "C": "75",
            "D": "100"
        },
        "correct_answer": "B",
        "explanation": "200 × 25/100 = 200 × 0.25 = 50"
    },
    {
        "subject": "matematik",
        "topic": "Oran-Orantı",
        "difficulty": "orta",
        "question_text": "a/b = 3/4 ise 2a/b kaçtır?",
        "options": {
            "A": "3/2",
            "B": "6/4",
            "C": "3/4",
            "D": "6/8"
        },
        "correct_answer": "A",
        "explanation": "a/b = 3/4 ise 2a/b = 2 × (a/b) = 2 × (3/4) = 6/4 = 3/2"
    },
    {
        "subject": "matematik",
        "topic": "Olasılık",
        "difficulty": "orta",
        "question_text": "Bir zarın atılmasında çift sayı gelme olasılığı kaçtır?",
        "options": {
            "A": "1/6",
            "B": "1/3",
            "C": "1/2",
            "D": "2/3"
        },
        "correct_answer": "C",
        "explanation": "Zarda çift sayılar: 2, 4, 6 → 3 adet. Toplam: 6. Olasılık = 3/6 = 1/2"
    },
    {
        "subject": "matematik",
        "topic": "Fonksiyonlar",
        "difficulty": "zor",
        "question_text": "f(x) = 2x + 3 fonksiyonunda f(5) kaçtır?",
        "options": {
            "A": "10",
            "B": "13",
            "C": "15",
            "D": "8"
        },
        "correct_answer": "B",
        "explanation": "f(5) = 2(5) + 3 = 10 + 3 = 13"
    },
    # FEN BİLİMLERİ - 20 soru
    {
        "subject": "fen",
        "topic": "Fizik - Işık",
        "difficulty": "kolay",
        "question_text": "Işık hangi ortamda en hızlı yayılır?",
        "options": {
            "A": "Su",
            "B": "Cam",
            "C": "Boşluk (vakum)",
            "D": "Hava"
        },
        "correct_answer": "C",
        "explanation": "Işık boşlukta (vakumda) en hızlı yayılır, hızı saniyede yaklaşık 300.000 km'dir."
    },
    {
        "subject": "fen",
        "topic": "Fizik - Kuvvet",
        "difficulty": "kolay",
        "question_text": "Aşağıdakilerden hangisi kuvvetin birimi değildir?",
        "options": {
            "A": "Newton",
            "B": "Kilogram-kuvvet",
            "C": "Joule",
            "D": "Dyn"
        },
        "correct_answer": "C",
        "explanation": "Joule, enerji ve iş birimidir. Newton, kilogram-kuvvet ve dyn kuvvet birimleridir."
    },
    {
        "subject": "fen",
        "topic": "Kimya - Madde",
        "difficulty": "orta",
        "question_text": "Aşağıdakilerden hangisi bileşiktir?",
        "options": {
            "A": "Oksijen (O₂)",
            "B": "Demir (Fe)",
            "C": "Su (H₂O)",
            "D": "Azot (N₂)"
        },
        "correct_answer": "C",
        "explanation": "Su (H₂O) iki farklı elementten (hidrojen ve oksijen) oluşan bir bileşiktir. Diğerleri element veya element molekülüdür."
    },
    {
        "subject": "fen",
        "topic": "Kimya - Atom",
        "difficulty": "orta",
        "question_text": "Atomun çekirdeğinde hangi tanecikler bulunur?",
        "options": {
            "A": "Elektron ve proton",
            "B": "Proton ve nötron",
            "C": "Elektron ve nötron",
            "D": "Sadece proton"
        },
        "correct_answer": "B",
        "explanation": "Atomun çekirdeğinde proton (+) ve nötron (yüksüz) bulunur. Elektronlar çekirdeğin etrafındaki yörüngelerde döner."
    },
    {
        "subject": "fen",
        "topic": "Biyoloji - Hücre",
        "difficulty": "zor",
        "question_text": "DNA'nın yapısında bulunan azotlu bazlar hangileridir?",
        "options": {
            "A": "Adenin, Guanin, Sitozin, Timin",
            "B": "Adenin, Guanin, Sitozin, Urasil",
            "C": "Adenin, Timin, Urasil, Sitozin",
            "D": "Guanin, Sitozin, Urasil, Timin"
        },
        "correct_answer": "A",
        "explanation": "DNA'da Adenin (A), Guanin (G), Sitozin (C) ve Timin (T) bulunur. Urasil (U) ise RNA'da bulunur."
    },
    {
        "subject": "fen",
        "topic": "Biyoloji - Sindirim",
        "difficulty": "kolay",
        "question_text": "Karbonhidratların sindirimi hangi organda başlar?",
        "options": {
            "A": "Mide",
            "B": "İnce bağırsak",
            "C": "Ağız",
            "D": "Kalın bağırsak"
        },
        "correct_answer": "C",
        "explanation": "Karbonhidratların sindirimi ağızda tükürük amilaz enzimi ile başlar."
    },
    {
        "subject": "fen",
        "topic": "Biyoloji - Dolaşım",
        "difficulty": "orta",
        "question_text": "İnsan kalbinde kaç odacık vardır?",
        "options": {
            "A": "2",
            "B": "3",
            "C": "4",
            "D": "5"
        },
        "correct_answer": "C",
        "explanation": "İnsan kalbinde 4 odacık vardır: 2 kulakçık (sağ ve sol) ve 2 karıncık (sağ ve sol)."
    },
    {
        "subject": "fen",
        "topic": "Fizik - Elektrik",
        "difficulty": "orta",
        "question_text": "Elektrik akımının birimi nedir?",
        "options": {
            "A": "Volt",
            "B": "Ohm",
            "C": "Amper",
            "D": "Watt"
        },
        "correct_answer": "C",
        "explanation": "Elektrik akımının birimi Amper'dir. Volt gerilim, Ohm direnç, Watt güç birimidir."
    },
    {
        "subject": "fen",
        "topic": "Yer Bilimi",
        "difficulty": "kolay",
        "question_text": "Dünya'nın en sıcak katmanı hangisidir?",
        "options": {
            "A": "Kabuk",
            "B": "Manto",
            "C": "Dış çekirdek",
            "D": "İç çekirdek"
        },
        "correct_answer": "D",
        "explanation": "Dünya'nın en sıcak katmanı iç çekirdektir. Sıcaklığı yaklaşık 5000-6000°C'dir."
    },
    {
        "subject": "fen",
        "topic": "Fizik - Ses",
        "difficulty": "orta",
        "question_text": "Ses hangi ortamda yayılamaz?",
        "options": {
            "A": "Hava",
            "B": "Su",
            "C": "Demir",
            "D": "Boşluk (vakum)"
        },
        "correct_answer": "D",
        "explanation": "Ses mekanik bir dalgadır ve yayılmak için maddesel ortama ihtiyaç duyar. Boşlukta (vakumda) yayılamaz."
    },
    # İNKILAP TARİHİ - 10 soru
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
        "explanation": "TBMM 23 Nisan 1920'de Ankara'da açılmıştır. Bu tarih bugün Ulusal Egemenlik ve Çocuk Bayramı olarak kutlanmaktadır."
    },
    {
        "subject": "inkılap",
        "topic": "Kurtuluş Savaşı",
        "difficulty": "kolay",
        "question_text": "Mustafa Kemal Samsun'a hangi tarihte çıkmıştır?",
        "options": {
            "A": "19 Mayıs 1919",
            "B": "23 Nisan 1920",
            "C": "29 Ekim 1923",
            "D": "30 Ağustos 1922"
        },
        "correct_answer": "A",
        "explanation": "Mustafa Kemal 19 Mayıs 1919'da Samsun'a çıkmıştır. Bu tarih Kurtuluş Savaşı'nın başlangıcı kabul edilir ve bugün Atatürk'ü Anma, Gençlik ve Spor Bayramı olarak kutlanır."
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
        "explanation": "Soyadı Kanunu 21 Haziran 1934'te kabul edilmiştir. Bu kanunla tüm vatandaşların soyadı alması zorunlu hale gelmiştir."
    },
    {
        "subject": "inkılap",
        "topic": "İnkılaplar",
        "difficulty": "orta",
        "question_text": "Harf İnkılabı hangi yıl yapılmıştır?",
        "options": {
            "A": "1925",
            "B": "1928",
            "C": "1930",
            "D": "1932"
        },
        "correct_answer": "B",
        "explanation": "1 Kasım 1928'de Harf İnkılabı yapılmış ve Latin alfabesi kabul edilmiştir."
    },
    {
        "subject": "inkılap",
        "topic": "Cumhuriyet",
        "difficulty": "kolay",
        "question_text": "Cumhuriyet hangi tarihte ilan edilmiştir?",
        "options": {
            "A": "23 Nisan 1920",
            "B": "30 Ağustos 1922",
            "C": "29 Ekim 1923",
            "D": "24 Temmuz 1923"
        },
        "correct_answer": "C",
        "explanation": "Cumhuriyet 29 Ekim 1923'te ilan edilmiştir. Bu tarih her yıl Cumhuriyet Bayramı olarak kutlanmaktadır."
    },
    {
        "subject": "inkılap",
        "topic": "Savaşlar",
        "difficulty": "orta",
        "question_text": "Büyük Taarruz hangi tarihte başlamıştır?",
        "options": {
            "A": "26 Ağustos 1922",
            "B": "30 Ağustos 1922",
            "C": "9 Eylül 1922",
            "D": "11 Ekim 1922"
        },
        "correct_answer": "A",
        "explanation": "Büyük Taarruz 26 Ağustos 1922'de başlamış, 30 Ağustos'ta Başkomutanlık Meydan Muharebesi kazanılmıştır."
    },
    {
        "subject": "inkılap",
        "topic": "Antlaşmalar",
        "difficulty": "zor",
        "question_text": "Lozan Antlaşması hangi tarihte imzalanmıştır?",
        "options": {
            "A": "24 Temmuz 1923",
            "B": "29 Ekim 1923",
            "C": "11 Ekim 1922",
            "D": "30 Ağustos 1922"
        },
        "correct_answer": "A",
        "explanation": "Lozan Antlaşması 24 Temmuz 1923'te İsviçre'nin Lozan şehrinde imzalanmıştır. Bu antlaşma ile Türkiye'nin bağımsızlığı uluslararası alanda tanınmıştır."
    },
    {
        "subject": "inkılap",
        "topic": "Atatürk",
        "difficulty": "kolay",
        "question_text": "Atatürk'e 'Atatürk' soyadı hangi yıl verilmiştir?",
        "options": {
            "A": "1923",
            "B": "1928",
            "C": "1934",
            "D": "1938"
        },
        "correct_answer": "C",
        "explanation": "1934 yılında çıkarılan Soyadı Kanunu ile TBMM tarafından Mustafa Kemal'e 'Atatürk' soyadı verilmiştir."
    },
    {
        "subject": "inkılap",
        "topic": "Kongre",
        "difficulty": "orta",
        "question_text": "Sivas Kongresi hangi tarihte toplanmıştır?",
        "options": {
            "A": "4-11 Eylül 1919",
            "B": "23 Temmuz-7 Ağustos 1919",
            "C": "28 Ocak 1920",
            "D": "23 Nisan 1920"
        },
        "correct_answer": "A",
        "explanation": "Sivas Kongresi 4-11 Eylül 1919 tarihleri arasında toplanmıştır. Bu kongrede bölgesel dernekler birleştirilerek Anadolu ve Rumeli Müdafaa-i Hukuk Cemiyeti kurulmuştur."
    },
    {
        "subject": "inkılap",
        "topic": "Kongre",
        "difficulty": "orta",
        "question_text": "Erzurum Kongresi hangi tarihte toplanmıştır?",
        "options": {
            "A": "4-11 Eylül 1919",
            "B": "23 Temmuz-7 Ağustos 1919",
            "C": "28 Ocak 1920",
            "D": "23 Nisan 1920"
        },
        "correct_answer": "B",
        "explanation": "Erzurum Kongresi 23 Temmuz-7 Ağustos 1919 tarihleri arasında toplanmıştır. Bu kongre Doğu Anadolu'daki cemiyetleri birleştirmiştir."
    },
    # DİN KÜLTÜRÜ - 10 soru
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
        "explanation": "İslam'ın beş şartı: Kelime-i Şehadet, Namaz, Oruç, Zekat ve Hac'dır. Oruç tutmak bunlardan biridir."
    },
    {
        "subject": "din",
        "topic": "İslam'ın Şartları",
        "difficulty": "kolay",
        "question_text": "Günde kaç vakit namaz kılınır?",
        "options": {
            "A": "3",
            "B": "4",
            "C": "5",
            "D": "6"
        },
        "correct_answer": "C",
        "explanation": "Günde 5 vakit namaz kılınır: Sabah, öğle, ikindi, akşam ve yatsı."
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
    {
        "subject": "din",
        "topic": "Kur'an",
        "difficulty": "kolay",
        "question_text": "Kur'an-ı Kerim kaç sureden oluşmaktadır?",
        "options": {
            "A": "100",
            "B": "114",
            "C": "120",
            "D": "124"
        },
        "correct_answer": "B",
        "explanation": "Kur'an-ı Kerim 114 sureden oluşmaktadır."
    },
    {
        "subject": "din",
        "topic": "Hz. Muhammed",
        "difficulty": "orta",
        "question_text": "Hz. Muhammed (s.a.v.) hangi şehirde doğmuştur?",
        "options": {
            "A": "Medine",
            "B": "Mekke",
            "C": "Kudüs",
            "D": "Taif"
        },
        "correct_answer": "B",
        "explanation": "Hz. Muhammed (s.a.v.) 571 yılında Mekke'de doğmuştur."
    },
    {
        "subject": "din",
        "topic": "Hicret",
        "difficulty": "orta",
        "question_text": "Hicret hangi yıl gerçekleşmiştir?",
        "options": {
            "A": "610",
            "B": "620",
            "C": "622",
            "D": "632"
        },
        "correct_answer": "C",
        "explanation": "Hz. Muhammed (s.a.v.) ve Müslümanlar 622 yılında Mekke'den Medine'ye hicret etmişlerdir. Bu tarih Hicri takvimin başlangıcıdır."
    },
    {
        "subject": "din",
        "topic": "Ahlak",
        "difficulty": "kolay",
        "question_text": "Aşağıdakilerden hangisi güzel ahlak örneklerinden biri değildir?",
        "options": {
            "A": "Dürüstlük",
            "B": "Yardımseverlik",
            "C": "Kibir",
            "D": "Sabır"
        },
        "correct_answer": "C",
        "explanation": "Kibir (kendini üstün görme) İslam'da kötü huy olarak kabul edilir. Dürüstlük, yardımseverlik ve sabır güzel ahlak örnekleridir."
    },
    {
        "subject": "din",
        "topic": "İbadet",
        "difficulty": "orta",
        "question_text": "Ramazan ayında hangi ibadet yapılır?",
        "options": {
            "A": "Hac",
            "B": "Oruç",
            "C": "Kurban",
            "D": "Umre"
        },
        "correct_answer": "B",
        "explanation": "Ramazan ayında oruç tutulur. Bu, İslam'ın beş şartından biridir."
    },
    {
        "subject": "din",
        "topic": "Kutsal Kitaplar",
        "difficulty": "orta",
        "question_text": "Tevrat hangi peygambere indirilmiştir?",
        "options": {
            "A": "Hz. İsa",
            "B": "Hz. Davut",
            "C": "Hz. Musa",
            "D": "Hz. İbrahim"
        },
        "correct_answer": "C",
        "explanation": "Tevrat Hz. Musa'ya indirilmiştir. İncil Hz. İsa'ya, Zebur Hz. Davut'a indirilmiştir."
    },
    {
        "subject": "din",
        "topic": "Melekler",
        "difficulty": "kolay",
        "question_text": "Vahiy getirmekle görevli melek hangisidir?",
        "options": {
            "A": "Mikail",
            "B": "Cebrail",
            "C": "Azrail",
            "D": "İsrafil"
        },
        "correct_answer": "B",
        "explanation": "Cebrail vahiy getirmekle görevli melektir. Mikail rızık, Azrail ölüm, İsrafil sur üflemekle görevlidir."
    },
    # İNGİLİZCE - 10 soru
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
        "explanation": "3. tekil şahıs (She) için Simple Present Tense'de fiil '-s' veya '-es' eki alır: 'goes'"
    },
    {
        "subject": "ingilizce",
        "topic": "Grammar",
        "difficulty": "kolay",
        "question_text": "Choose the correct option: They _____ playing football now.",
        "options": {
            "A": "is",
            "B": "am",
            "C": "are",
            "D": "be"
        },
        "correct_answer": "C",
        "explanation": "They ile 'are' kullanılır. Present Continuous: They are playing football now."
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
    {
        "subject": "ingilizce",
        "topic": "Vocabulary",
        "difficulty": "kolay",
        "question_text": "What is the meaning of 'happy'?",
        "options": {
            "A": "Üzgün",
            "B": "Mutlu",
            "C": "Kızgın",
            "D": "Yorgun"
        },
        "correct_answer": "B",
        "explanation": "'Happy' kelimesi 'mutlu' anlamına gelir."
    },
    {
        "subject": "ingilizce",
        "topic": "Grammar",
        "difficulty": "orta",
        "question_text": "Choose the correct option: I _____ my homework yesterday.",
        "options": {
            "A": "do",
            "B": "does",
            "C": "did",
            "D": "done"
        },
        "correct_answer": "C",
        "explanation": "'Yesterday' geçmiş zaman belirteci olduğu için Simple Past Tense kullanılır: 'did'"
    },
    {
        "subject": "ingilizce",
        "topic": "Grammar",
        "difficulty": "orta",
        "question_text": "Choose the correct option: There _____ a book on the table.",
        "options": {
            "A": "is",
            "B": "are",
            "C": "am",
            "D": "be"
        },
        "correct_answer": "A",
        "explanation": "'A book' tekil olduğu için 'is' kullanılır: There is a book."
    },
    {
        "subject": "ingilizce",
        "topic": "Reading",
        "difficulty": "orta",
        "question_text": "'I am from Turkey.' cümlesinin anlamı nedir?",
        "options": {
            "A": "Türkiye'ye gidiyorum.",
            "B": "Türkiye'deyim.",
            "C": "Türkiyeliyim.",
            "D": "Türkiye'yi seviyorum."
        },
        "correct_answer": "C",
        "explanation": "'I am from Turkey' ifadesi 'Ben Türkiyeliyim / Türkiye'denim' anlamına gelir."
    },
    {
        "subject": "ingilizce",
        "topic": "Grammar",
        "difficulty": "zor",
        "question_text": "Choose the correct option: If it _____, we will stay at home.",
        "options": {
            "A": "rain",
            "B": "rains",
            "C": "rained",
            "D": "raining"
        },
        "correct_answer": "B",
        "explanation": "First Conditional yapısında 'if' cümlesinde Simple Present kullanılır: If it rains..."
    },
    {
        "subject": "ingilizce",
        "topic": "Vocabulary",
        "difficulty": "kolay",
        "question_text": "'Apple' kelimesinin Türkçe karşılığı nedir?",
        "options": {
            "A": "Armut",
            "B": "Elma",
            "C": "Portakal",
            "D": "Muz"
        },
        "correct_answer": "B",
        "explanation": "'Apple' kelimesi 'elma' anlamına gelir."
    },
    {
        "subject": "ingilizce",
        "topic": "Grammar",
        "difficulty": "orta",
        "question_text": "Choose the correct option: He is _____ than his brother.",
        "options": {
            "A": "tall",
            "B": "taller",
            "C": "tallest",
            "D": "more tall"
        },
        "correct_answer": "B",
        "explanation": "Karşılaştırma yaparken tek heceli sıfatlara '-er' eki eklenir: taller"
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
    else:
        # Update existing questions if needed
        logger.info(f"Database already has {count} questions")

# ============== HELPER FUNCTIONS ==============

async def get_used_question_ids(user_id: str) -> set:
    """Get question IDs that user has already answered in completed exams"""
    completed_exams = await db.exams.find({
        "user_id": user_id,
        "status": "completed"
    }).to_list(1000)
    
    used_ids = set()
    for exam in completed_exams:
        used_ids.update(exam.get("question_ids", []))
    
    return used_ids

async def generate_questions_if_needed(subject: str, needed_count: int, exclude_ids: set) -> List[str]:
    """Generate AI questions if not enough questions available"""
    if not EMERGENT_LLM_KEY:
        return []
    
    try:
        subject_info = SUBJECTS.get(subject)
        if not subject_info:
            return []
        
        prompt = f"""Sen bir LGS (Liselere Geçiş Sistemi) sınav sorusu yazarısın. 
8. sınıf müfredatına uygun, {needed_count} adet {subject_info['name']} için çeşitli zorluklarda (kolay %30, orta %50, zor %20) çoktan seçmeli soru üret.

ÖNEMLI KURALLAR:
1. Her soruda hangi kelimenin üzerinde işlem yapılacağı **kelime** formatıyla belirtilmeli (örn: "**soğuk** sözcüğü" veya "**ter** döktü")
2. Her sorunun detaylı açıklaması olmalı
3. Şıklar birbirine benzer uzunlukta olmalı
4. Sorular 8. sınıf seviyesine uygun olmalı

JSON formatında yanıt ver:
{{
    "questions": [
        {{
            "question_text": "...",
            "options": {{"A": "...", "B": "...", "C": "...", "D": "..."}},
            "correct_answer": "A/B/C/D",
            "explanation": "...",
            "topic": "...",
            "difficulty": "kolay/orta/zor"
        }}
    ]
}}

Sadece JSON döndür, başka açıklama yazma."""

        chat = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=f"lgs-auto-{uuid.uuid4()}",
            system_message="Sen bir Türk eğitim uzmanısın. LGS sınavı için kaliteli sorular üretiyorsun."
        ).with_model("openai", "gpt-4o")
        
        response = await chat.send_message(UserMessage(text=prompt))
        
        response_text = response.strip()
        if response_text.startswith("```json"):
            response_text = response_text[7:]
        if response_text.startswith("```"):
            response_text = response_text[3:]
        if response_text.endswith("```"):
            response_text = response_text[:-3]
        
        data = json.loads(response_text)
        generated_ids = []
        
        for q in data.get("questions", []):
            question_obj = Question(
                subject=subject,
                topic=q.get("topic", "Genel"),
                difficulty=q.get("difficulty", "orta"),
                question_text=q["question_text"],
                options=q["options"],
                correct_answer=q["correct_answer"],
                explanation=q.get("explanation"),
                source="ai"
            )
            await db.questions.insert_one(question_obj.dict())
            generated_ids.append(question_obj.id)
        
        logger.info(f"Generated {len(generated_ids)} AI questions for {subject}")
        return generated_ids
        
    except Exception as e:
        logger.error(f"AI question generation error: {e}")
        return []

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

ÖNEMLI KURALLAR:
1. Sorularda vurgulanan kelimeler **kelime** formatıyla belirtilmeli (örn: "**soğuk** sözcüğü")
2. Her sorunun detaylı açıklaması olmalı
3. Şıklarda da vurgulanan kelimeler **kelime** formatıyla yazılmalı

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
    """Create a new exam - avoids questions from completed exams"""
    await seed_demo_questions()
    
    # Get question IDs already used by this user
    used_question_ids = await get_used_question_ids(request.user_id)
    
    # Determine subjects and question counts based on exam type
    if request.exam_type == "full":
        subjects = list(SUBJECTS.keys())
        question_counts = {s: SUBJECTS[s]["questions"] for s in subjects}
        total_time = 155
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
        per_subject = request.question_count // len(subjects)
        question_counts = {s: per_subject for s in subjects}
        time_per_q = {s: 2 if SUBJECTS[s]["type"] == "sayisal" else 1.5 for s in subjects}
        total_time = int(sum(question_counts[s] * time_per_q[s] for s in subjects))
    else:
        raise HTTPException(status_code=400, detail="Invalid exam type")
    
    # Get questions for each subject
    question_ids = []
    for subject in subjects:
        needed_count = question_counts.get(subject, 10)
        
        # Build query - exclude already used questions
        query = {"subject": subject}
        if used_question_ids:
            query["id"] = {"$nin": list(used_question_ids)}
        if request.difficulty:
            query["difficulty"] = request.difficulty
        
        # Get available questions
        available_questions = await db.questions.find(query).to_list(needed_count * 3)
        
        # If not enough questions, try to generate more with AI
        if len(available_questions) < needed_count:
            shortfall = needed_count - len(available_questions)
            logger.info(f"Not enough {subject} questions. Need {shortfall} more.")
            
            # Try AI generation
            new_ids = await generate_questions_if_needed(subject, shortfall, used_question_ids)
            
            # Re-fetch available questions
            if new_ids:
                available_questions = await db.questions.find(query).to_list(needed_count * 3)
        
        # Select questions
        if len(available_questions) >= needed_count:
            selected = random.sample(available_questions, needed_count)
        else:
            # Use what we have, even if less than needed
            selected = available_questions
            logger.warning(f"Only {len(selected)} questions available for {subject}, needed {needed_count}")
        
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
    
    questions = await db.questions.find({"id": {"$in": exam["question_ids"]}}).to_list(200)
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
    
    questions = await db.questions.find({"id": {"$in": exam["question_ids"]}}).to_list(200)
    question_map = {q["id"]: q for q in questions}
    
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
        
        # Include question details and explanation in answer
        answer_details.append({
            "question_id": answer.question_id,
            "selected_answer": answer.selected_answer,
            "correct_answer": question["correct_answer"],
            "is_correct": is_correct,
            "time_spent": answer.time_spent,
            "subject": subject,
            "question_text": question["question_text"],
            "options": question["options"],
            "explanation": question.get("explanation", "")
        })
    
    total_net = total_correct - (total_wrong / 3)
    for subject in subject_results:
        sr = subject_results[subject]
        sr["net"] = sr["correct"] - (sr["wrong"] / 3)
    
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
    
    await db.exams.update_one(
        {"id": exam_id},
        {"$set": {"status": "completed", "completed_at": datetime.utcnow()}}
    )
    
    return result

@api_router.get("/exams/{exam_id}/result")
async def get_exam_result(exam_id: str):
    """Get exam result with full question details"""
    result = await db.exam_results.find_one({"exam_id": exam_id})
    if not result:
        raise HTTPException(status_code=404, detail="Result not found")
    return result

# ============== STATISTICS ==============

@api_router.get("/stats/{user_id}")
async def get_user_stats(user_id: str):
    """Get user statistics"""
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
    
    total_exams = len(results)
    total_questions = sum(len(r["answers"]) for r in results)
    average_net = sum(r["total_net"] for r in results) / total_exams
    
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
    
    for subject in subject_stats:
        ss = subject_stats[subject]
        ss["average_net"] = round(ss["total_net"] / ss["count"], 2) if ss["count"] > 0 else 0
    
    recent_results = sorted(results, key=lambda x: x["created_at"], reverse=True)[:10]
    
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
    
    for i, q in enumerate(questions, 1):
        # Convert **text** to <b>text</b> for PDF
        question_text = q.question_text.replace("**", "<b>").replace("**", "</b>")
        story.append(Paragraph(f"<b>Soru {i}:</b> {question_text}", question_style))
        for opt_key in ['A', 'B', 'C', 'D']:
            opt_text = q.options.get(opt_key, '').replace("**", "<b>").replace("**", "</b>")
            story.append(Paragraph(f"{opt_key}) {opt_text}", option_style))
        story.append(Spacer(1, 15))
    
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
    
    start_hour = settings.get("start_hour", 17)
    end_hour = settings.get("end_hour", 20)
    
    if not (start_hour <= current_hour < end_hour):
        return {"should_notify": False}
    
    if settings.get("weekdays_only", False) and now.weekday() >= 5:
        return {"should_notify": False}
    
    last_activity = user.get("last_activity", now)
    days_inactive = (now - last_activity).days
    
    week_ago = now - timedelta(days=7)
    recent_exams = await db.exam_results.count_documents({
        "user_id": user_id,
        "created_at": {"$gte": week_ago}
    })
    
    messages = [
        "Bugün deneme sınavına hazır mısın?",
        "Matematik quizine ne dersin?",
        "Hedefine ulaşmak için bugün çalışalım mı?",
        "LGS'ye bir adım daha yaklaş!",
    ]
    
    if days_inactive >= 3:
        messages = [
            f"Seni {days_inactive} gündür özledik! Geri dönmeye hazır mısın?",
            "Uzun süredir görüşemedik, bugün bir quiz yapalım mı?"
        ]
    elif recent_exams == 0:
        messages = [
            "Bu hafta henüz deneme yapmadın, hadi başlayalım!",
            "Yeni sorular seni bekliyor!"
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
    # Drop old questions and reseed with new ones
    await db.questions.delete_many({})
    await seed_demo_questions()
    logger.info("LGS Hazırlık API started - Questions reseeded")

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
