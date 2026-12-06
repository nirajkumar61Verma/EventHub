from datetime import datetime, timedelta, date
from enum import Enum
import base64
import binascii
import hashlib
import json
import logging
import os
import re
import secrets
import smtplib
import ssl
from email.message import EmailMessage
import jwt
from urllib.parse import quote, urlencode, urlsplit
from urllib.request import Request as URLRequest, urlopen
from urllib.error import HTTPError, URLError
from pwdlib import PasswordHash
from fastapi import FastAPI, Depends, HTTPException, Header, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import AliasChoices, BaseModel, EmailStr, Field, field_validator
from sqlalchemy import create_engine, String, Integer, Float, Boolean, DateTime, Date, ForeignKey, Text, UniqueConstraint, func, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, Session, relationship, sessionmaker

DATABASE_URL = os.getenv("DATABASE_URL", "postgresql+psycopg://eventhub:eventhub_dev@localhost:5432/eventhub")
JWT_SECRET = os.getenv("JWT_SECRET", "local-secret")
ADMIN_EMAIL = os.getenv("ADMIN_EMAIL", "admin@eventhub.local")
ADMIN_PASSWORD = os.getenv("ADMIN_PASSWORD", "Admin@123")
FRONTEND_BASE_URL = os.getenv("EVENTHUB_FRONTEND_URL", "http://localhost:5173").rstrip("/")
TURNSTILE_SECRET_KEY = os.getenv("EVENTHUB_TURNSTILE_SECRET_KEY", "")
GOOGLE_CLIENT_ID = os.getenv("EVENTHUB_GOOGLE_CLIENT_ID", "")
GOOGLE_JWKS_CLIENT = jwt.PyJWKClient(
    "https://www.googleapis.com/oauth2/v3/certs",
    cache_jwk_set=True,
    timeout=5,
)
SMTP_HOST = os.getenv("EVENTHUB_SMTP_HOST", "")
SMTP_PORT = int(os.getenv("EVENTHUB_SMTP_PORT", "587"))
SMTP_USERNAME = os.getenv("EVENTHUB_SMTP_USERNAME", "")
SMTP_PASSWORD = os.getenv("EVENTHUB_SMTP_PASSWORD", "")
SMTP_FROM_EMAIL = os.getenv("EVENTHUB_SMTP_FROM_EMAIL", "")
SMTP_STARTTLS = os.getenv("EVENTHUB_SMTP_STARTTLS", "true").lower() == "true"
PLATFORM_TERMS_VERSION = "2026-12-06-v1"
logger = logging.getLogger(__name__)

engine = create_engine(DATABASE_URL, pool_pre_ping=True)
SessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False)
pwd = PasswordHash.recommended()
app = FastAPI(title="EventHub API", version="2.0")

app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_credentials=True, allow_methods=["*"], allow_headers=["*"])

class Base(DeclarativeBase): pass

class User(Base):
    __tablename__="users"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    email: Mapped[str | None] = mapped_column(String(255), unique=True, index=True, nullable=True)
    phone: Mapped[str] = mapped_column(String(30), default="")
    alternate_contact_phone: Mapped[str | None] = mapped_column(String(30), default="", nullable=True)
    preferred_contact_method: Mapped[str] = mapped_column(String(20), default="")
    preferred_languages: Mapped[str] = mapped_column(Text, default="[]")
    city: Mapped[str] = mapped_column(String(100), default="")
    state: Mapped[str] = mapped_column(String(100), default="")
    address_line1: Mapped[str] = mapped_column(String(240), default="")
    address_line2: Mapped[str] = mapped_column(String(240), default="")
    locality: Mapped[str] = mapped_column(String(120), default="")
    postal_code: Mapped[str] = mapped_column(String(6), default="")
    password_hash: Mapped[str] = mapped_column(String(255))
    role: Mapped[str] = mapped_column(String(30), default="CUSTOMER")
    active: Mapped[bool] = mapped_column(Boolean, default=True)
    email_verified: Mapped[bool] = mapped_column(Boolean, default=False)
    referral_code: Mapped[str | None] = mapped_column(String(20), unique=True, index=True, nullable=True)
    referral_source: Mapped[str] = mapped_column(String(80), default="")
    referred_by_user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    terms_accepted_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    terms_version: Mapped[str | None] = mapped_column(String(32), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

class UserPreferences(Base):
    __tablename__="user_preferences"
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), primary_key=True)
    email_notifications: Mapped[bool] = mapped_column(Boolean, default=True)
    booking_updates: Mapped[bool] = mapped_column(Boolean, default=True)
    shortlist_updates: Mapped[bool] = mapped_column(Boolean, default=True)
    marketing_emails: Mapped[bool] = mapped_column(Boolean, default=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

class PasswordResetToken(Base):
    __tablename__="password_reset_tokens"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    expires_at: Mapped[datetime] = mapped_column(DateTime)
    used_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)

class Category(Base):
    __tablename__="service_categories"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(120), unique=True)
    description: Mapped[str] = mapped_column(Text, default="")
    active: Mapped[bool] = mapped_column(Boolean, default=True)

class Service(Base):
    __tablename__="services"
    id: Mapped[int] = mapped_column(primary_key=True)
    category_id: Mapped[int] = mapped_column(ForeignKey("service_categories.id"))
    name: Mapped[str] = mapped_column(String(120))
    active: Mapped[bool] = mapped_column(Boolean, default=True)

class Provider(Base):
    __tablename__="providers"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), unique=True)
    business_name: Mapped[str] = mapped_column(String(180))
    business_title: Mapped[str] = mapped_column(String(180), default="")
    contact_email: Mapped[str | None] = mapped_column(String(255), default="", nullable=True)
    contact_phone: Mapped[str | None] = mapped_column(String(30), default="", nullable=True)
    alternate_contact_phone: Mapped[str | None] = mapped_column(String(30), default="", nullable=True)
    logo_data: Mapped[str] = mapped_column(Text, default="")
    instagram_url: Mapped[str] = mapped_column(String(500), default="")
    facebook_url: Mapped[str] = mapped_column(String(500), default="")
    youtube_url: Mapped[str] = mapped_column(String(500), default="")
    linkedin_url: Mapped[str] = mapped_column(String(500), default="")
    website_url: Mapped[str] = mapped_column(String(500), default="")
    category: Mapped[str] = mapped_column(String(120))
    provider_type: Mapped[str] = mapped_column(String(120), default="General Events")
    city: Mapped[str] = mapped_column(String(100), default="Ranchi")
    state: Mapped[str] = mapped_column(String(100), default="")
    description: Mapped[str] = mapped_column(Text, default="")
    service_radius: Mapped[int] = mapped_column(Integer, default=25)
    service_pincodes: Mapped[str] = mapped_column(Text, default="[]")
    service_areas: Mapped[list["ProviderServiceArea"]] = relationship(
        back_populates="provider",
        cascade="all, delete-orphan",
        lazy="selectin",
    )
    years_experience: Mapped[int] = mapped_column(Integer, default=1)
    starting_price: Mapped[float] = mapped_column(Float, default=0)
    price_unit: Mapped[str] = mapped_column(String(30), default="event")
    rating: Mapped[float] = mapped_column(Float, default=0)
    review_count: Mapped[int] = mapped_column(Integer, default=0)
    verified: Mapped[bool] = mapped_column(Boolean, default=False)
    verification_status: Mapped[str] = mapped_column(String(30), default="PENDING")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

class PostalLocation(Base):
    __tablename__="postal_locations"
    pincode: Mapped[str] = mapped_column(String(6), primary_key=True)
    city: Mapped[str] = mapped_column(String(100))
    district: Mapped[str] = mapped_column(String(100), default="")
    state: Mapped[str] = mapped_column(String(100), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

class ProviderServiceArea(Base):
    __tablename__="provider_service_areas"
    __table_args__=(UniqueConstraint("provider_id","pincode",name="uq_provider_service_area_pincode"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    provider_id: Mapped[int] = mapped_column(ForeignKey("providers.id", ondelete="CASCADE"), index=True)
    pincode: Mapped[str] = mapped_column(ForeignKey("postal_locations.pincode"), index=True)
    enabled: Mapped[bool] = mapped_column(Boolean, default=True)
    provider: Mapped[Provider] = relationship(back_populates="service_areas")
    location: Mapped[PostalLocation] = relationship(lazy="joined")

class ProviderOffering(Base):
    __tablename__="provider_offerings"
    id: Mapped[int] = mapped_column(primary_key=True)
    provider_id: Mapped[int] = mapped_column(ForeignKey("providers.id"), index=True)
    title: Mapped[str] = mapped_column(String(120))
    category: Mapped[str] = mapped_column(String(60), default="Service")
    description: Mapped[str] = mapped_column(Text, default="")
    inclusions: Mapped[str] = mapped_column(Text, default="")
    price: Mapped[float] = mapped_column(Float)
    price_unit: Mapped[str] = mapped_column(String(20))
    minimum_quantity: Mapped[int | None] = mapped_column(Integer, nullable=True)
    event_types: Mapped[str] = mapped_column(Text, default="[]")
    all_events: Mapped[bool] = mapped_column(Boolean, default=False)
    position: Mapped[int] = mapped_column(Integer, default=0)

class ProviderMessage(Base):
    __tablename__="provider_messages"
    id: Mapped[int] = mapped_column(primary_key=True)
    provider_id: Mapped[int] = mapped_column(ForeignKey("providers.id"), index=True)
    customer_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    message: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

class SupportMessage(Base):
    __tablename__="support_messages"
    id: Mapped[int] = mapped_column(primary_key=True)
    customer_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), index=True, nullable=True)
    provider_id: Mapped[int | None] = mapped_column(ForeignKey("providers.id"), nullable=True, index=True)
    sender_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), index=True, nullable=True)
    guest_session_hash: Mapped[str | None] = mapped_column(String(64), index=True, nullable=True)
    guest_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    message: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

class PlannerShortlist(Base):
    __tablename__="planner_shortlist"
    __table_args__=(UniqueConstraint("customer_id","provider_id",name="uq_planner_shortlist_customer_provider"),)
    id: Mapped[int] = mapped_column(primary_key=True)
    customer_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    provider_id: Mapped[int] = mapped_column(ForeignKey("providers.id"))
    note: Mapped[str] = mapped_column(Text, default="")
    status: Mapped[str] = mapped_column(String(30), default="SHORTLISTED")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

class Event(Base):
    __tablename__="events"
    id: Mapped[int] = mapped_column(primary_key=True)
    customer_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    event_type: Mapped[str] = mapped_column(String(100))
    city: Mapped[str] = mapped_column(String(100))
    state: Mapped[str] = mapped_column(String(100), default="")
    event_date: Mapped[date] = mapped_column(Date)
    guests: Mapped[int] = mapped_column(Integer)
    budget: Mapped[float] = mapped_column(Float)
    status: Mapped[str] = mapped_column(String(30), default="OPEN")

class EventGallery(Base):
    __tablename__="event_galleries"
    id: Mapped[int] = mapped_column(primary_key=True)
    event_id: Mapped[int] = mapped_column(ForeignKey("events.id"), unique=True, index=True)
    public_id: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    image_data: Mapped[str] = mapped_column(Text, default="")
    album_url: Mapped[str] = mapped_column(String(2000), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

class EventImage(Base):
    __tablename__="event_images"
    id: Mapped[int] = mapped_column(primary_key=True)
    event_id: Mapped[int] = mapped_column(ForeignKey("events.id", ondelete="CASCADE"), index=True)
    file_name: Mapped[str] = mapped_column(String(180))
    image_data: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

class ProviderPortfolioImage(Base):
    __tablename__="provider_portfolio_images"
    id: Mapped[int] = mapped_column(primary_key=True)
    provider_id: Mapped[int] = mapped_column(ForeignKey("providers.id", ondelete="CASCADE"), index=True)
    file_name: Mapped[str] = mapped_column(String(180))
    image_data: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

class ProviderNotification(Base):
    __tablename__="provider_notifications"
    id: Mapped[int] = mapped_column(primary_key=True)
    provider_id: Mapped[int] = mapped_column(ForeignKey("providers.id"), index=True)
    customer_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    event_id: Mapped[int | None] = mapped_column(ForeignKey("events.id"), nullable=True, index=True)
    notification_type: Mapped[str] = mapped_column(String(30))
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow, index=True)
    read_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)

class Requirement(Base):
    __tablename__="event_requirements"
    id: Mapped[int] = mapped_column(primary_key=True)
    event_id: Mapped[int] = mapped_column(ForeignKey("events.id"))
    service_name: Mapped[str] = mapped_column(String(120))
    details: Mapped[str] = mapped_column(Text, default="")

class QuoteRequest(Base):
    __tablename__="quote_requests"
    id: Mapped[int] = mapped_column(primary_key=True)
    event_id: Mapped[int] = mapped_column(ForeignKey("events.id"))
    provider_id: Mapped[int] = mapped_column(ForeignKey("providers.id"))
    customer_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    details: Mapped[str] = mapped_column(Text, default="")
    status: Mapped[str] = mapped_column(String(30), default="PENDING")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

class QuoteNegotiationMessage(Base):
    __tablename__="quote_negotiation_messages"
    id: Mapped[int] = mapped_column(primary_key=True)
    request_id: Mapped[int] = mapped_column(ForeignKey("quote_requests.id"), index=True)
    sender_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    message: Mapped[str] = mapped_column(Text)
    proposed_amount: Mapped[float | None] = mapped_column(Float, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

class Quote(Base):
    __tablename__="quotes"
    id: Mapped[int] = mapped_column(primary_key=True)
    request_id: Mapped[int] = mapped_column(ForeignKey("quote_requests.id"))
    provider_id: Mapped[int] = mapped_column(ForeignKey("providers.id"))
    amount: Mapped[float] = mapped_column(Float)
    service_items: Mapped[str] = mapped_column(Text, default="[]")
    unit: Mapped[str] = mapped_column(String(30), default="event")
    notes: Mapped[str] = mapped_column(Text, default="")
    valid_until: Mapped[date | None] = mapped_column(Date, nullable=True)
    status: Mapped[str] = mapped_column(String(30), default="SUBMITTED")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

class Booking(Base):
    __tablename__="bookings"
    id: Mapped[int] = mapped_column(primary_key=True)
    event_id: Mapped[int] = mapped_column(ForeignKey("events.id"))
    quote_id: Mapped[int] = mapped_column(ForeignKey("quotes.id"))
    customer_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    provider_id: Mapped[int] = mapped_column(ForeignKey("providers.id"))
    amount: Mapped[float] = mapped_column(Float)
    status: Mapped[str] = mapped_column(String(30), default="CONFIRMED")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

class Review(Base):
    __tablename__="reviews"
    id: Mapped[int] = mapped_column(primary_key=True)
    booking_id: Mapped[int | None] = mapped_column(ForeignKey("bookings.id"), unique=True, nullable=True)
    customer_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    provider_id: Mapped[int] = mapped_column(ForeignKey("providers.id"))
    rating: Mapped[float] = mapped_column(Float)
    quality: Mapped[float] = mapped_column(Float, default=0)
    professionalism: Mapped[float] = mapped_column(Float, default=0)
    communication: Mapped[float] = mapped_column(Float, default=0)
    value: Mapped[float] = mapped_column(Float, default=0)
    timeliness: Mapped[float] = mapped_column(Float, default=0)
    comment: Mapped[str] = mapped_column(Text, default="")
    published: Mapped[bool] = mapped_column(Boolean, default=True)
    reported: Mapped[bool] = mapped_column(Boolean, default=False)
    report_reason: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

class ReviewImage(Base):
    __tablename__="review_images"
    id: Mapped[int] = mapped_column(primary_key=True)
    review_id: Mapped[int] = mapped_column(ForeignKey("reviews.id", ondelete="CASCADE"), index=True)
    file_name: Mapped[str] = mapped_column(String(180))
    image_data: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=datetime.utcnow)

class Availability(Base):
    __tablename__="provider_availability"
    id: Mapped[int] = mapped_column(primary_key=True)
    provider_id: Mapped[int] = mapped_column(ForeignKey("providers.id"))
    available_date: Mapped[date] = mapped_column(Date)
    available: Mapped[bool] = mapped_column(Boolean, default=True)

def db():
    s=SessionLocal()
    try: yield s
    finally: s.close()

def token(user):
    return jwt.encode({"sub":str(user.id),"role":user.role,"exp":datetime.utcnow()+timedelta(hours=12)}, JWT_SECRET, algorithm="HS256")

def current_user(authorization: str = Header(default=""), s: Session = Depends(db)):
    if not authorization.startswith("Bearer "): raise HTTPException(401,"Login required")
    try: payload=jwt.decode(authorization[7:],JWT_SECRET,algorithms=["HS256"]); uid=int(payload["sub"])
    except Exception: raise HTTPException(401,"Invalid token")
    u=s.get(User,uid)
    if not u: raise HTTPException(401,"User not found")
    if not u.active: raise HTTPException(403,"Account is disabled")
    return u

def admin(u=Depends(current_user)):
    if u.role!="ADMIN": raise HTTPException(403,"Admin role required")
    return u

def normalize_login_phone(value:str)->str:
    digits=re.sub(r"\D","",value)
    if digits.startswith("0091") and len(digits)==14:
        return digits[4:]
    if digits.startswith("91") and len(digits)==12:
        return digits[2:]
    if digits.startswith("0") and len(digits)==11:
        return digits[1:]
    return digits

def validate_login_phone(value:str)->str:
    phone=value.strip()
    if not 7<=len(normalize_login_phone(phone))<=15:
        raise ValueError("Enter a valid mobile number with 7 to 15 digits")
    return phone

SUPPORTED_CONTACT_METHODS={"","Call","WhatsApp"}
SUPPORTED_LANGUAGES={"Assamese","Bengali","English","Gujarati","Hindi","Kannada","Kashmiri","Konkani","Malayalam","Marathi","Nepali","Odia","Punjabi","Sanskrit","Tamil","Telugu","Urdu"}

def validate_contact_method(value:str)->str:
    if value not in SUPPORTED_CONTACT_METHODS:
        raise ValueError("Choose Call, WhatsApp, or no preference")
    return value

def validate_preferred_languages(value:list[str])->list[str]:
    cleaned=list(dict.fromkeys(language.strip() for language in value if language.strip()))
    if any(language not in SUPPORTED_LANGUAGES for language in cleaned):
        raise ValueError("Choose from the supported language list")
    return cleaned

def validate_service_pincodes(value:list[str])->list[str]:
    pincodes=list(dict.fromkeys(pincode.strip() for pincode in value))
    if any(not re.fullmatch(r"[1-9][0-9]{5}",pincode) for pincode in pincodes):
        raise ValueError("Service PIN codes must be valid 6-digit Indian PIN codes")
    return pincodes

class ProviderServiceAreaIn(BaseModel):
    pincode:str=Field(pattern=r"^[1-9][0-9]{5}$")
    enabled:bool=True

class Signup(BaseModel):
    name:str=Field(validation_alias=AliasChoices("full_name","name"))
    email:EmailStr|None=None
    phone:str=Field(min_length=7,max_length=30)
    alternate_contact_phone:str=Field(default="",max_length=30)
    preferred_contact_method:str=Field(default="Call",max_length=20)
    preferred_languages:list[str]=Field(default_factory=list,max_length=10)
    password:str=Field(min_length=6)
    role:str="CUSTOMER"
    referral_source:str=Field(default="",max_length=80)
    referral_code:str=Field(default="",max_length=20)
    terms_accepted:bool=False
    terms_version:str=Field(default="",max_length=32)
    business_name:str=""
    business_title:str=Field(default="",max_length=180)
    logo_data:str=Field(default="",max_length=700000)
    instagram_url:str=Field(default="",max_length=500)
    facebook_url:str=Field(default="",max_length=500)
    youtube_url:str=Field(default="",max_length=500)
    linkedin_url:str=Field(default="",max_length=500)
    website_url:str=Field(default="",max_length=500)
    provider_type:str=Field(default="General Events",max_length=120)
    description:str=""
    city:str=""
    state:str=""
    service_radius:int=Field(default=25,ge=1)
    service_pincodes:list[str]=Field(default_factory=list,max_length=500)
    service_areas:list[ProviderServiceAreaIn]=Field(default_factory=list,max_length=500)
    years_experience:int=Field(default=1,ge=0)

    @field_validator("preferred_contact_method")
    @classmethod
    def validate_preferred_contact_method(cls,value):
        return validate_contact_method(value)

    @field_validator("phone")
    @classmethod
    def validate_phone_for_login(cls,value):
        return validate_login_phone(value)

    @field_validator("email", mode="before")
    @classmethod
    def normalize_optional_email(cls,value):
        return value.strip() or None if isinstance(value,str) else value

    @field_validator("preferred_languages")
    @classmethod
    def validate_preferred_languages(cls,value):
        return validate_preferred_languages(value)

    @field_validator("service_pincodes")
    @classmethod
    def validate_service_pincodes_field(cls,value):
        return validate_service_pincodes(value)

    @field_validator("service_areas")
    @classmethod
    def validate_signup_service_areas(cls,value):
        codes=[area.pincode for area in value]
        if len(codes)!=len(set(codes)):
            raise ValueError("A service PIN code can only be listed once")
        return value

class ProfileUpdate(BaseModel):
    full_name:str=Field(min_length=1,max_length=120)
    email:EmailStr|None=None
    phone:str=Field(min_length=7,max_length=30)
    alternate_contact_phone:str=Field(default="",max_length=30)
    preferred_contact_method:str=Field(default="",max_length=20)
    preferred_languages:list[str]=Field(default_factory=list,max_length=10)
    address_line1:str=Field(min_length=1,max_length=240)
    address_line2:str=Field(default="",max_length=240)
    locality:str=Field(min_length=1,max_length=120)
    city:str=Field(min_length=1,max_length=100)
    state:str=Field(min_length=1,max_length=100)
    postal_code:str=Field(pattern=r"^[1-9][0-9]{5}$")

    @field_validator("preferred_contact_method")
    @classmethod
    def validate_preferred_contact_method(cls,value):
        return validate_contact_method(value)

    @field_validator("phone")
    @classmethod
    def validate_phone_for_login(cls,value):
        return validate_login_phone(value)

    @field_validator("email", mode="before")
    @classmethod
    def normalize_optional_email(cls,value):
        return value.strip() or None if isinstance(value,str) else value

    @field_validator("preferred_languages")
    @classmethod
    def validate_preferred_languages(cls,value):
        return validate_preferred_languages(value)
class Login(BaseModel):
    identifier:str=Field(
        min_length=3,
        max_length=255,
        validation_alias=AliasChoices("identifier","email","phone"),
    )
    password:str
class PasswordResetRequest(BaseModel):
    email:EmailStr
    captcha_token:str=Field(min_length=1,max_length=4096)

    @field_validator("email", mode="before")
    @classmethod
    def normalize_reset_email(cls,value):
        return value.strip().lower() if isinstance(value,str) else value
class PasswordResetConfirm(BaseModel):
    token:str=Field(min_length=20,max_length=256)
    new_password:str=Field(min_length=8,max_length=128)
class PasswordChange(BaseModel):
    current_password:str=Field(min_length=1)
    new_password:str=Field(min_length=8,max_length=128)
class NotificationPreferencesIn(BaseModel):
    email_notifications:bool
    booking_updates:bool
    shortlist_updates:bool
    marketing_emails:bool
class EventImageIn(BaseModel):
    file_name:str=Field(min_length=1,max_length=180)
    image_data:str=Field(min_length=1,max_length=2_800_000)

    @field_validator("file_name")
    @classmethod
    def sanitize_event_image_name(cls,value):
        name=re.sub(r"[\x00-\x1f/\\]","_",value).strip()
        if not name:
            raise ValueError("Each image must have a file name")
        return name

    @field_validator("image_data")
    @classmethod
    def validate_event_image_data(cls,value):
        try:
            header,payload=value.split(",",1)
            mime=header.removeprefix("data:").removesuffix(";base64")
            if header!=f"data:{mime};base64" or mime not in {"image/png","image/jpeg","image/webp"}:
                raise ValueError("Unsupported image format")
            content=base64.b64decode(payload,validate=True)
        except (ValueError,binascii.Error) as cause:
            raise ValueError("Event images must be valid PNG, JPEG, or WebP files") from cause
        if len(content)>2*1024*1024:
            raise ValueError("Each event image must be 2 MB or smaller")
        valid_image=(
            (mime=="image/png" and content.startswith(b"\x89PNG\r\n\x1a\n"))
            or (mime=="image/jpeg" and content.startswith(b"\xff\xd8\xff"))
            or (mime=="image/webp" and len(content)>=12 and content[:4]==b"RIFF" and content[8:12]==b"WEBP")
        )
        if not valid_image:
            raise ValueError("Uploaded file content does not match a supported image type")
        return value

class ProviderPortfolioImageIn(BaseModel):
    file_name:str=Field(min_length=1,max_length=180)
    image_data:str=Field(min_length=1,max_length=2_800_000)

    @field_validator("file_name")
    @classmethod
    def sanitize_portfolio_image_name(cls,value):
        name=re.sub(r"[\x00-\x1f/\\]","_",value).strip()
        if not name:
            raise ValueError("Each portfolio image must have a file name")
        return name

    @field_validator("image_data")
    @classmethod
    def validate_portfolio_image_data(cls,value):
        try:
            header,payload=value.split(",",1)
            mime=header.removeprefix("data:").removesuffix(";base64")
            if header!=f"data:{mime};base64" or mime not in {"image/png","image/jpeg","image/webp"}:
                raise ValueError("Unsupported image format")
            content=base64.b64decode(payload,validate=True)
        except (ValueError,binascii.Error) as cause:
            raise ValueError("Portfolio images must be valid PNG, JPEG, or WebP files") from cause
        if len(content)>2*1024*1024:
            raise ValueError("Each portfolio image must be 2 MB or smaller")
        valid_image=(
            (mime=="image/png" and content.startswith(b"\x89PNG\r\n\x1a\n"))
            or (mime=="image/jpeg" and content.startswith(b"\xff\xd8\xff"))
            or (mime=="image/webp" and len(content)>=12 and content[:4]==b"RIFF" and content[8:12]==b"WEBP")
        )
        if not valid_image:
            raise ValueError("Uploaded file content does not match a supported image type")
        return value

class ProviderPortfolioIn(BaseModel):
    images:list[ProviderPortfolioImageIn]=Field(default_factory=list,max_length=15)

    @field_validator("images")
    @classmethod
    def validate_total_portfolio_size(cls,value):
        total_size=sum(
            len(base64.b64decode(image.image_data.split(",",1)[1],validate=True))
            for image in value
        )
        if total_size>8*1024*1024:
            raise ValueError("Provider portfolio images must total 8 MB or less")
        return value

class EventRequestIn(BaseModel):
    event_type:str=Field(min_length=1,max_length=100)
    city:str=Field(min_length=1,max_length=100)
    state:str=Field(min_length=1,max_length=100)
    event_date:date
    guests:int=Field(gt=0,le=100000)
    budget:float=Field(ge=0,allow_inf_nan=False)
    provider_ids:list[int]=Field(min_length=1,max_length=25)
    services:list[str]=Field(default_factory=list,max_length=20)
    venue:str=Field(default="",max_length=300)
    details:str=Field(default="",max_length=4000)
    publish_gallery:bool=False
    gallery_image:str=Field(default="",max_length=3_000_000)
    album_url:str=Field(default="",max_length=2000)
    event_images:list[EventImageIn]=Field(default_factory=list,max_length=8)

    @field_validator("event_images")
    @classmethod
    def validate_total_event_images(cls,value):
        total_size=sum(
            len(base64.b64decode(image.image_data.split(",",1)[1],validate=True))
            for image in value
        )
        if total_size>8*1024*1024:
            raise ValueError("Event inspiration images must total 8 MB or less")
        return value

    @field_validator("gallery_image")
    @classmethod
    def validate_gallery_image(cls,value):
        if not value:
            return ""
        try:
            header,payload=value.split(",",1)
            mime=header.removeprefix("data:").removesuffix(";base64")
            if header!=f"data:{mime};base64" or mime not in {"image/png","image/jpeg","image/webp"}:
                raise ValueError("Unsupported image format")
            content=base64.b64decode(payload,validate=True)
        except (ValueError,binascii.Error):
            raise ValueError("Gallery image must be a valid PNG, JPEG, or WebP image")
        if len(content)>2*1024*1024:
            raise ValueError("Gallery image must be 2 MB or smaller")
        valid_image=(
            (mime=="image/png" and content.startswith(b"\x89PNG\r\n\x1a\n"))
            or (mime=="image/jpeg" and content.startswith(b"\xff\xd8\xff"))
            or (mime=="image/webp" and len(content)>=12 and content[:4]==b"RIFF" and content[8:12]==b"WEBP")
        )
        if not valid_image:
            raise ValueError("Uploaded file content does not match a supported image type")
        return value

    @field_validator("album_url")
    @classmethod
    def validate_album_url(cls,value):
        value=value.strip()
        if not value:
            return ""
        parsed=urlsplit(value)
        if parsed.scheme not in {"https","http"} or not parsed.netloc or any(char.isspace() for char in value):
            raise ValueError("Album link must be a valid HTTP or HTTPS URL")
        return value
class CustomerEventUpdateIn(BaseModel):
    event_type:str=Field(min_length=1,max_length=100)
    city:str=Field(min_length=1,max_length=100)
    state:str=Field(min_length=1,max_length=100)
    event_date:date
    guests:int=Field(gt=0,le=100000)
    budget:float=Field(ge=0,allow_inf_nan=False)
    services:list[str]=Field(default_factory=list,max_length=20)
    details:str=Field(default="",max_length=4000)
class ProviderIn(BaseModel):
    business_name:str=Field(min_length=1,max_length=180)
    category:str=Field(min_length=1,max_length=120)
    city:str=Field(min_length=1,max_length=100)
    state:str=Field(min_length=1,max_length=100)
    contact_email:EmailStr|None=None
    contact_phone:str|None=Field(default=None,max_length=30)
    alternate_contact_phone:str|None=Field(default=None,max_length=30)
    description:str=Field(default="",max_length=4000)
    years_experience:int=Field(default=1,ge=0)
    service_radius:int=Field(default=25,ge=1)
    service_pincodes:list[str]=Field(default_factory=list,max_length=500)
    service_areas:list[ProviderServiceAreaIn]=Field(default_factory=list,max_length=500)
    starting_price:float=Field(default=0,ge=0,allow_inf_nan=False)
    price_unit:str=Field(default="event",max_length=30)
    business_title:str=Field(default="",max_length=180)
    logo_data:str=Field(default="",max_length=700000)
    instagram_url:str=Field(default="",max_length=500)
    facebook_url:str=Field(default="",max_length=500)
    youtube_url:str=Field(default="",max_length=500)
    linkedin_url:str=Field(default="",max_length=500)
    website_url:str=Field(default="",max_length=500)

    @field_validator("contact_email",mode="before")
    @classmethod
    def empty_contact_email_is_optional(cls,value):
        if isinstance(value,str) and not value.strip():
            return None
        return value

    @field_validator("service_pincodes")
    @classmethod
    def validate_service_pincodes_field(cls,value):
        return validate_service_pincodes(value)

    @field_validator("service_areas")
    @classmethod
    def validate_provider_service_areas(cls,value):
        codes=[area.pincode for area in value]
        if len(codes)!=len(set(codes)):
            raise ValueError("A service PIN code can only be listed once")
        return value

    @field_validator("service_pincodes")
    @classmethod
    def validate_service_pincodes(cls,value):
        return validate_service_pincodes(value)
class ProviderOfferingIn(BaseModel):
    title:str=Field(min_length=1,max_length=120)
    category:str=Field(default="Service",min_length=1,max_length=60)
    description:str=Field(default="",max_length=1000)
    inclusions:str=Field(default="",max_length=1000)
    price:float=Field(gt=0,allow_inf_nan=False)
    price_unit:str=Field(pattern=r"^(plate|person|hour|day|event|package)$")
    minimum_quantity:int|None=Field(default=None,ge=1,le=100000)
    event_types:list[str]=Field(default_factory=list,max_length=30)
    all_events:bool=False

    @field_validator("title","category","price_unit",mode="before")
    @classmethod
    def strip_offering_labels(cls,value):
        return value.strip() if isinstance(value,str) else value

    @field_validator("event_types")
    @classmethod
    def clean_event_types(cls,value):
        cleaned=[item.strip() for item in value if item.strip()]
        if len(cleaned)!=len(set(item.casefold() for item in cleaned)):
            raise ValueError("Choose each event type only once")
        if any(len(item)>100 for item in cleaned):
            raise ValueError("Event type names must be 100 characters or fewer")
        return cleaned

class GoogleLogin(BaseModel):
    credential:str=Field(min_length=1,max_length=8192)
    terms_accepted:bool=False
    terms_version:str=Field(default="",max_length=32)

class GoogleProfileDetails(BaseModel):
    phone:str|None=Field(default=None,max_length=30)
    city:str|None=Field(default=None,max_length=100)
    state:str|None=Field(default=None,max_length=100)
    preferred_contact_method:str|None=Field(default=None,max_length=20)

    @field_validator("phone","city","state","preferred_contact_method",mode="before")
    @classmethod
    def clean_optional_strings(cls,value):
        return value.strip() or None if isinstance(value,str) else value

    @field_validator("phone")
    @classmethod
    def validate_optional_phone(cls,value):
        return validate_login_phone(value) if value else value

    @field_validator("preferred_contact_method")
    @classmethod
    def validate_optional_contact_method(cls,value):
        return validate_contact_method(value) if value is not None else value

class ProviderOfferingsIn(BaseModel):
    offerings:list[ProviderOfferingIn]=Field(max_length=50)
class ProviderMessageIn(BaseModel):
    message:str=Field(min_length=1,max_length=2000)

    @field_validator("message")
    @classmethod
    def message_must_not_be_blank(cls,value):
        message=value.strip()
        if not message:
            raise ValueError("Message cannot be blank")
        return message

class SupportMessageIn(BaseModel):
    message:str=Field(min_length=1,max_length=2000)
    provider_id:int|None=None

    @field_validator("message")
    @classmethod
    def support_message_must_not_be_blank(cls,value):
        message=value.strip()
        if not message:
            raise ValueError("Message cannot be blank")
        return message

class CategoryIn(BaseModel): name:str; description:str=""
class ServiceIn(BaseModel): category_id:int; name:str
class QuoteServiceItemIn(BaseModel):
    service:str=Field(min_length=1,max_length=120)
    amount:float=Field(gt=0,allow_inf_nan=False)

class QuoteIn(BaseModel):
    amount:float=Field(gt=0,allow_inf_nan=False)
    unit:str=Field(default="event",pattern=r"^(plate|person|hour|day|event|package)$")
    notes:str=Field(default="",max_length=2000)
    service_items:list[QuoteServiceItemIn]=Field(default_factory=list,max_length=30)
    valid_until:date|None=None
class QuoteNegotiationMessageIn(BaseModel):
    message:str=Field(min_length=1,max_length=2000)
    proposed_amount:float|None=Field(default=None,gt=0,allow_inf_nan=False)

    @field_validator("message")
    @classmethod
    def validate_negotiation_message(cls,value):
        message=value.strip()
        if not message:
            raise ValueError("Message cannot be blank")
        return message
class ReviewIn(BaseModel):
    rating:float=Field(ge=1,le=5); quality:float=Field(ge=1,le=5); professionalism:float=Field(ge=1,le=5)
    communication:float=Field(ge=1,le=5); value:float=Field(ge=1,le=5); timeliness:float=Field(ge=1,le=5); comment:str=""
    images:list[ProviderPortfolioImageIn]=Field(default_factory=list,max_length=5)

    @field_validator("images")
    @classmethod
    def validate_review_image_total(cls,value):
        if sum(
            len(base64.b64decode(image.image_data.split(",",1)[1],validate=True))
            for image in value
        )>8*1024*1024:
            raise ValueError("Review images must total 8 MB or less")
        return value

class ProviderReviewIn(BaseModel):
    rating:float=Field(ge=1,le=5)
    comment:str=Field(default="",max_length=2000)
    images:list[ProviderPortfolioImageIn]=Field(default_factory=list,max_length=5)

    @field_validator("images")
    @classmethod
    def validate_review_image_total(cls,value):
        if sum(
            len(base64.b64decode(image.image_data.split(",",1)[1],validate=True))
            for image in value
        )>8*1024*1024:
            raise ValueError("Review images must total 8 MB or less")
        return value
class PlannerShortlistIn(BaseModel):
    provider_id:int
    note:str=Field(default="",max_length=2000)
class PlannerShortlistNote(BaseModel):
    note:str=Field(default="",max_length=2000)
class ReportIn(BaseModel): reason:str

@app.on_event("startup")
def startup():
    Base.metadata.create_all(engine)
    with engine.begin() as connection:
        connection.execute(text("ALTER TABLE quotes ADD COLUMN IF NOT EXISTS service_items TEXT NOT NULL DEFAULT '[]'"))
        connection.execute(text("ALTER TABLE provider_offerings ADD COLUMN IF NOT EXISTS event_types TEXT NOT NULL DEFAULT '[]'"))
        connection.execute(text("ALTER TABLE provider_offerings ADD COLUMN IF NOT EXISTS all_events BOOLEAN NOT NULL DEFAULT FALSE"))
        connection.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS phone VARCHAR(30) NOT NULL DEFAULT ''"))
        connection.execute(text("ALTER TABLE users ALTER COLUMN email DROP NOT NULL"))
        connection.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS alternate_contact_phone VARCHAR(30)"))
        connection.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS preferred_contact_method VARCHAR(20) NOT NULL DEFAULT ''"))
        connection.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS preferred_languages TEXT NOT NULL DEFAULT '[]'"))
        connection.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS city VARCHAR(100) NOT NULL DEFAULT ''"))
        connection.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS state VARCHAR(100) NOT NULL DEFAULT ''"))
        connection.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS address_line1 VARCHAR(240) NOT NULL DEFAULT ''"))
        connection.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS address_line2 VARCHAR(240) NOT NULL DEFAULT ''"))
        connection.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS locality VARCHAR(120) NOT NULL DEFAULT ''"))
        connection.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS postal_code VARCHAR(6) NOT NULL DEFAULT ''"))
        connection.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT FALSE"))
        connection.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS active BOOLEAN NOT NULL DEFAULT TRUE"))
        connection.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS referral_code VARCHAR(20)"))
        connection.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS referral_source VARCHAR(80) NOT NULL DEFAULT ''"))
        connection.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS referred_by_user_id INTEGER REFERENCES users(id)"))
        connection.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS terms_accepted_at TIMESTAMP"))
        connection.execute(text("ALTER TABLE users ADD COLUMN IF NOT EXISTS terms_version VARCHAR(32)"))
        connection.execute(text("ALTER TABLE support_messages ALTER COLUMN customer_id DROP NOT NULL"))
        connection.execute(text("ALTER TABLE support_messages ALTER COLUMN sender_id DROP NOT NULL"))
        connection.execute(text("ALTER TABLE support_messages ADD COLUMN IF NOT EXISTS guest_session_hash VARCHAR(64)"))
        connection.execute(text("ALTER TABLE support_messages ADD COLUMN IF NOT EXISTS guest_name VARCHAR(120)"))
        connection.execute(text("CREATE INDEX IF NOT EXISTS ix_support_messages_guest_session_hash ON support_messages (guest_session_hash)"))
        connection.execute(text("CREATE UNIQUE INDEX IF NOT EXISTS ix_users_referral_code ON users (referral_code)"))
        connection.execute(text("ALTER TABLE providers ADD COLUMN IF NOT EXISTS provider_type VARCHAR(120) NOT NULL DEFAULT 'General Events'"))
        connection.execute(text("ALTER TABLE providers ADD COLUMN IF NOT EXISTS service_radius INTEGER NOT NULL DEFAULT 25"))
        connection.execute(text("ALTER TABLE providers ADD COLUMN IF NOT EXISTS service_pincodes TEXT NOT NULL DEFAULT '[]'"))
        connection.execute(text("ALTER TABLE providers ADD COLUMN IF NOT EXISTS state VARCHAR(100) NOT NULL DEFAULT ''"))
        connection.execute(text("ALTER TABLE providers ADD COLUMN IF NOT EXISTS business_title VARCHAR(180) NOT NULL DEFAULT ''"))
        connection.execute(text("ALTER TABLE providers ADD COLUMN IF NOT EXISTS contact_email VARCHAR(255)"))
        connection.execute(text("ALTER TABLE providers ADD COLUMN IF NOT EXISTS contact_phone VARCHAR(30)"))
        connection.execute(text("ALTER TABLE providers ADD COLUMN IF NOT EXISTS alternate_contact_phone VARCHAR(30)"))
        connection.execute(text("ALTER TABLE providers ADD COLUMN IF NOT EXISTS logo_data TEXT NOT NULL DEFAULT ''"))
        connection.execute(text("ALTER TABLE providers ADD COLUMN IF NOT EXISTS instagram_url VARCHAR(500) NOT NULL DEFAULT ''"))
        connection.execute(text("ALTER TABLE providers ADD COLUMN IF NOT EXISTS facebook_url VARCHAR(500) NOT NULL DEFAULT ''"))
        connection.execute(text("ALTER TABLE providers ADD COLUMN IF NOT EXISTS youtube_url VARCHAR(500) NOT NULL DEFAULT ''"))
        connection.execute(text("ALTER TABLE providers ADD COLUMN IF NOT EXISTS linkedin_url VARCHAR(500) NOT NULL DEFAULT ''"))
        connection.execute(text("ALTER TABLE providers ADD COLUMN IF NOT EXISTS website_url VARCHAR(500) NOT NULL DEFAULT ''"))
        connection.execute(text("UPDATE providers SET contact_email=users.email FROM users WHERE providers.user_id=users.id AND providers.contact_email IS NULL"))
        connection.execute(text("UPDATE providers SET contact_phone=users.phone FROM users WHERE providers.user_id=users.id AND providers.contact_phone IS NULL"))
        connection.execute(text("UPDATE providers SET alternate_contact_phone=users.alternate_contact_phone FROM users WHERE providers.user_id=users.id AND providers.alternate_contact_phone IS NULL AND users.alternate_contact_phone IS NOT NULL"))
        connection.execute(text("ALTER TABLE events ADD COLUMN IF NOT EXISTS state VARCHAR(100) NOT NULL DEFAULT ''"))
        connection.execute(text("ALTER TABLE reviews ALTER COLUMN booking_id DROP NOT NULL"))
    with SessionLocal() as s:
        users=s.query(User).all()
        for user in users:
            if user.referral_code and re.fullmatch(r"EH-[A-Z0-9]{8}", user.referral_code):
                continue
            user.referral_code=generate_referral_code(s)
            s.flush()
        s.commit()
        if not s.query(User).filter_by(email=ADMIN_EMAIL).first():
            s.add(User(
                name="EventHub Admin",
                email=ADMIN_EMAIL,
                password_hash=pwd.hash(ADMIN_PASSWORD),
                role="ADMIN",
                referral_code=generate_referral_code(s),
            ))
        if s.query(Category).count()==0:
            cats=[("Photography","Photography and event coverage"),("Catering","Food and beverage services"),("Decoration","Stage, floral and venue decoration"),("Music & DJ","DJ, sound and live music"),("Makeup","Bridal and event makeup")]
            s.add_all([Category(name=n,description=d) for n,d in cats])
        s.commit()

@app.get("/health")
def health(): return {"status":"ok"}

def generate_referral_code(s:Session)->str:
    while True:
        code="EH-"+"".join(secrets.choice("ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789") for _ in range(8))
        if not s.query(User.id).filter_by(referral_code=code).first():
            return code

def ensure_referral_code(u:User,s:Session)->str:
    if not u.referral_code or not re.fullmatch(r"EH-[A-Z0-9]{8}",u.referral_code):
        u.referral_code=generate_referral_code(s)
        s.commit()
    return u.referral_code

@app.post("/api/v1/auth/signup")
def signup(x:Signup,s:Session=Depends(db)):
    if not x.terms_accepted or x.terms_version != PLATFORM_TERMS_VERSION:
        raise HTTPException(400,"Review and accept the current Terms and Platform Disclaimer before creating an account")
    email=str(x.email).lower() if x.email else None
    if email and s.query(User).filter(func.lower(User.email)==email).first():
        raise HTTPException(409,"Email already registered")
    phone=x.phone.strip()
    phone_digits=normalize_login_phone(phone)
    existing_phones=s.query(User.phone).filter(User.phone!="").all()
    if any(normalize_login_phone(existing_phone[0])==phone_digits for existing_phone in existing_phones):
        raise HTTPException(409,"Mobile number already registered")
    role="PROVIDER" if x.role.upper()=="PROVIDER" else "CUSTOMER"
    if role=="PROVIDER":
        if not x.city.strip() or not x.state.strip():
            raise HTTPException(422,"Provider location requires a city and state")
        has_active_service_area = (
            any(area.enabled for area in x.service_areas)
            if x.service_areas
            else bool(x.service_pincodes)
        )
        if not has_active_service_area:
            raise HTTPException(422,"Enter at least one active service PIN code")
    referral_source=x.referral_source.strip()
    allowed_referral_sources={"Service provider","Customer referral","Social media","Search engine","EventHub website","Friend or family","Other"}
    if referral_source and referral_source not in allowed_referral_sources:
        raise HTTPException(400,"Choose a valid answer for how you heard about EventHub")
    referral_code=x.referral_code.strip().upper()
    referrer=None
    if referral_code:
        referrer=s.query(User).filter(
            User.referral_code==referral_code,
            User.role.in_(("CUSTOMER","PROVIDER","CUSTOMER_PROVIDER")),
            User.active.is_(True),
        ).first()
        if not referrer:
            raise HTTPException(400,"Referral code not found. Check the code and try again.")
    provider_fields={}
    if role=="PROVIDER":
        provider_fields={
            "business_title":x.business_title.strip(),
            "contact_email":email,
            "contact_phone":phone,
            "alternate_contact_phone":x.alternate_contact_phone.strip() or None,
            "logo_data":validate_logo_data(x.logo_data),
            "instagram_url":validate_social_url(x.instagram_url,"Instagram"),
            "facebook_url":validate_social_url(x.facebook_url,"Facebook"),
            "youtube_url":validate_social_url(x.youtube_url,"YouTube"),
            "linkedin_url":validate_social_url(x.linkedin_url,"LinkedIn"),
            "website_url":validate_social_url(x.website_url,"Website"),
            "service_pincodes":json.dumps(x.service_pincodes),
        }
    u=User(
        name=x.name,
        email=email,
        phone=phone,
        alternate_contact_phone=x.alternate_contact_phone.strip() or None,
        preferred_contact_method=x.preferred_contact_method,
        preferred_languages=json.dumps(x.preferred_languages,ensure_ascii=False),
        city=x.city,
        state=x.state,
        password_hash=pwd.hash(x.password),
        role=role,
        referral_code=generate_referral_code(s),
        referral_source=referral_source,
        referred_by_user_id=referrer.id if referrer else None,
        terms_accepted_at=datetime.utcnow(),
        terms_version=PLATFORM_TERMS_VERSION,
    )
    s.add(u); s.commit(); s.refresh(u)
    if role=="PROVIDER":
        provider_type=x.provider_type.strip() or "General Events"
        p=Provider(
            user_id=u.id,
            business_name=x.business_name.strip() or x.name,
            **provider_fields,
            category=provider_type,
            provider_type=provider_type,
            description=x.description,
            city=x.city,
            state=x.state,
            service_radius=x.service_radius,
            years_experience=x.years_experience,
        )
        s.add(p)
        s.flush()
        sync_provider_service_areas(s,p,x.service_areas,x.service_pincodes)
        s.commit()
    return {"access_token":token(u),"user":{"id":u.id,"name":u.name,"full_name":u.name,"email":u.email,"phone":u.phone,"alternate_contact_phone":u.alternate_contact_phone,"preferred_contact_method":u.preferred_contact_method,"preferred_languages":x.preferred_languages,"city":u.city,"state":u.state,"role":u.role,"active":u.active,"email_verified":u.email_verified,"referral_code":u.referral_code,"created_at":u.created_at.isoformat()}}

@app.post("/api/v1/auth/login")
def login(x:Login,s:Session=Depends(db)):
    identifier=x.identifier.strip()
    u=s.query(User).filter(func.lower(User.email)==identifier.lower()).first()
    if not u and "@" not in identifier:
        phone_digits=normalize_login_phone(identifier)
        if len(phone_digits)>=7:
            matches=[
                account for account in s.query(User).filter(User.phone!="").all()
                if normalize_login_phone(account.phone)==phone_digits
            ]
            if len(matches)>1:
                raise HTTPException(409,"This mobile number is linked to multiple accounts. Contact support to resolve it.")
            u=matches[0] if matches else None
    if not u or not pwd.verify(x.password,u.password_hash): raise HTTPException(401,"Invalid email/mobile number or password")
    if not u.active: raise HTTPException(403,"Account is disabled")
    referral_code=ensure_referral_code(u,s)
    return {"access_token":token(u),"user":{"id":u.id,"name":u.name,"full_name":u.name,"email":u.email,"phone":u.phone,"alternate_contact_phone":u.alternate_contact_phone,"preferred_contact_method":u.preferred_contact_method,"preferred_languages":json.loads(u.preferred_languages or "[]"),"city":u.city,"state":u.state,"role":u.role,"active":u.active,"email_verified":u.email_verified,"referral_code":referral_code,"created_at":u.created_at.isoformat()}}

def verify_google_credential(credential:str)->dict:
    if not GOOGLE_CLIENT_ID:
        raise HTTPException(503,"Google sign-in is not configured.")
    try:
        signing_key=GOOGLE_JWKS_CLIENT.get_signing_key_from_jwt(credential)
        claims=jwt.decode(
            credential,
            signing_key.key,
            algorithms=["RS256"],
            audience=GOOGLE_CLIENT_ID,
            issuer=["accounts.google.com","https://accounts.google.com"],
        )
    except (jwt.PyJWTError,ValueError) as cause:
        logger.info("Google credential verification failed")
        raise HTTPException(401,"Google sign-in could not be verified. Please try again.") from cause
    if (
        not isinstance(claims,dict)
        or str(claims.get("email_verified","")).lower()!="true"
        or not claims.get("sub")
        or not claims.get("email")
    ):
        raise HTTPException(401,"Google sign-in could not be verified. Please try again.")
    email=str(claims["email"]).strip().lower()
    if not (email.endswith("@gmail.com") or claims.get("hd")):
        raise HTTPException(
            401,
            "Google cannot verify ownership of this email address. Use your EventHub password instead.",
        )
    return claims

@app.post("/api/v1/auth/google")
def google_login(x:GoogleLogin,s:Session=Depends(db)):
    claims=verify_google_credential(x.credential)
    email=str(claims["email"]).strip().lower()
    user=s.query(User).filter(func.lower(User.email)==email).first()
    is_new_user=False
    if user:
        if not user.active:
            raise HTTPException(403,"Account is disabled")
        referral_code=ensure_referral_code(user,s)
    else:
        if not x.terms_accepted or x.terms_version!=PLATFORM_TERMS_VERSION:
            raise HTTPException(
                428,
                "Accept the current Terms and Platform Disclaimer to create your customer account with Google.",
            )
        user=User(
            name=str(claims.get("name") or email.split("@",1)[0])[:120],
            email=email,
            phone="",
            password_hash=pwd.hash(secrets.token_urlsafe(32)),
            role="CUSTOMER",
            active=True,
            email_verified=True,
            referral_code=generate_referral_code(s),
            terms_accepted_at=datetime.utcnow(),
            terms_version=PLATFORM_TERMS_VERSION,
        )
        s.add(user)
        try:
            s.commit()
        except IntegrityError:
            s.rollback()
            user=s.query(User).filter(func.lower(User.email)==email).first()
            if not user:
                logger.exception("Google account creation conflicted with an existing user record")
                raise HTTPException(409,"An account with this Google email already exists. Please try signing in again.")
            if not user.active:
                raise HTTPException(403,"Account is disabled")
            user.email_verified=True
            referral_code=ensure_referral_code(user,s)
        else:
            s.refresh(user)
            referral_code=user.referral_code
            is_new_user=True
    if user.email and not user.email_verified:
        user.email_verified=True
        s.commit()
    return {"access_token":token(user),"is_new_user":is_new_user,"user":{"id":user.id,"name":user.name,"full_name":user.name,"email":user.email,"phone":user.phone,"alternate_contact_phone":user.alternate_contact_phone,"preferred_contact_method":user.preferred_contact_method,"preferred_languages":json.loads(user.preferred_languages or "[]"),"city":user.city,"state":user.state,"role":user.role,"active":user.active,"email_verified":user.email_verified,"referral_code":referral_code,"created_at":user.created_at.isoformat()}}

@app.patch("/api/v1/auth/google/profile")
def update_google_profile_details(
    x:GoogleProfileDetails,
    u=Depends(current_user),
    s:Session=Depends(db),
):
    if u.role not in {"CUSTOMER","CUSTOMER_PROVIDER"}:
        raise HTTPException(403,"Optional Google profile details are only available to customer accounts.")
    if x.phone:
        phone_digits=normalize_login_phone(x.phone)
        existing_phones=s.query(User.phone).filter(User.id!=u.id,User.phone!="").all()
        if any(normalize_login_phone(existing_phone[0])==phone_digits for existing_phone in existing_phones):
            raise HTTPException(409,"Mobile number already registered")
        u.phone=x.phone.strip()
    if x.city is not None and x.city.strip() and not (x.state or u.state):
        raise HTTPException(400,"Select a state before adding a city.")
    if x.city is not None:
        u.city=x.city.strip()
    if x.state is not None:
        u.state=x.state.strip()
    if x.preferred_contact_method is not None:
        u.preferred_contact_method=x.preferred_contact_method
    s.commit()
    s.refresh(u)
    return user_profile_json(u)

def verify_turnstile(captcha_token:str):
    if not TURNSTILE_SECRET_KEY:
        raise HTTPException(503,"Password recovery CAPTCHA is not configured.")
    payload={"secret":TURNSTILE_SECRET_KEY,"response":captcha_token}
    request=URLRequest(
        "https://challenges.cloudflare.com/turnstile/v0/siteverify",
        data=urlencode(payload).encode(),
        headers={"Content-Type":"application/x-www-form-urlencoded"},
        method="POST",
    )
    try:
        with urlopen(request,timeout=8) as response:
            result=json.loads(response.read().decode())
    except (HTTPError,URLError,TimeoutError,ValueError) as cause:
        logger.exception("Turnstile verification request failed")
        raise HTTPException(503,"CAPTCHA verification is temporarily unavailable.") from cause
    if (
        not isinstance(result,dict)
        or not result.get("success")
        or result.get("action")!="password_reset"
    ):
        raise HTTPException(400,"Please complete the CAPTCHA challenge and try again.")

def password_reset_email_configured():
    if not SMTP_HOST or not SMTP_FROM_EMAIL:
        raise HTTPException(503,"Password recovery email delivery is not configured.")

def send_password_reset_email(email:str,reset_url:str):
    message=EmailMessage()
    message["Subject"]="Reset your EventHub password"
    message["From"]=SMTP_FROM_EMAIL
    message["To"]=email
    message.set_content(
        "We received a request to reset your EventHub password.\n\n"
        f"Use this one-time link within 30 minutes:\n{reset_url}\n\n"
        "If you did not request this change, you can ignore this email."
    )
    context=ssl.create_default_context()
    with smtplib.SMTP(SMTP_HOST,SMTP_PORT,timeout=10) as smtp:
        if SMTP_STARTTLS:
            smtp.starttls(context=context)
        if SMTP_USERNAME:
            smtp.login(SMTP_USERNAME,SMTP_PASSWORD)
        smtp.send_message(message)

@app.post("/api/v1/auth/password-reset/request")
def request_password_reset(x:PasswordResetRequest,s:Session=Depends(db)):
    verify_turnstile(x.captcha_token)
    password_reset_email_configured()
    now=datetime.utcnow()
    generic_response={
        "message":"If an account exists for that email, a password reset link will be sent shortly."
    }
    user=s.query(User).filter(
        func.lower(User.email)==str(x.email).lower(),
    ).with_for_update().first()
    if not user or not user.email:
        return generic_response
    recently_requested=s.query(PasswordResetToken.id).filter(
        PasswordResetToken.user_id==user.id,
        PasswordResetToken.created_at>=now-timedelta(minutes=1),
    ).first()
    if recently_requested:
        return generic_response
    for existing in s.query(PasswordResetToken).filter(
        PasswordResetToken.user_id==user.id,
        PasswordResetToken.used_at.is_(None),
    ):
        existing.used_at=now
    raw_token=secrets.token_urlsafe(32)
    reset_token=PasswordResetToken(
        user_id=user.id,
        token_hash=hashlib.sha256(raw_token.encode()).hexdigest(),
        created_at=now,
        expires_at=now+timedelta(minutes=30),
    )
    s.add(reset_token)
    s.commit()
    reset_url=f"{FRONTEND_BASE_URL}/?reset_token={quote(raw_token)}"
    try:
        send_password_reset_email(user.email,reset_url)
    except (OSError,smtplib.SMTPException,ssl.SSLError):
        logger.exception("Password reset email delivery failed")
        reset_token.used_at=datetime.utcnow()
        s.commit()
        return generic_response
    return generic_response

@app.post("/api/v1/auth/password-reset/confirm")
def confirm_password_reset(x:PasswordResetConfirm,s:Session=Depends(db)):
    token_hash=hashlib.sha256(x.token.encode()).hexdigest()
    reset_token=s.query(PasswordResetToken).filter(
        PasswordResetToken.token_hash==token_hash,
    ).with_for_update().first()
    now=datetime.utcnow()
    if (
        not reset_token
        or reset_token.used_at is not None
        or reset_token.expires_at<=now
    ):
        raise HTTPException(400,"This password reset link is invalid or has expired.")
    user=s.get(User,reset_token.user_id)
    if not user or not user.active:
        raise HTTPException(400,"This password reset link is invalid or has expired.")
    user.password_hash=pwd.hash(x.new_password)
    for outstanding in s.query(PasswordResetToken).filter(
        PasswordResetToken.user_id==user.id,
        PasswordResetToken.used_at.is_(None),
    ):
        outstanding.used_at=now
    s.commit()
    return {"message":"Your password has been reset. You can now sign in."}

def user_profile_json(u:User):
    return {
        "id":u.id,
        "full_name":u.name,
        "email":u.email,
        "phone":u.phone,
        "alternate_contact_phone":u.alternate_contact_phone or "",
        "preferred_contact_method":u.preferred_contact_method or "",
        "preferred_languages":json.loads(u.preferred_languages or "[]"),
        "city":u.city,
        "state":u.state,
        "address_line1":u.address_line1,
        "address_line2":u.address_line2,
        "locality":u.locality,
        "postal_code":u.postal_code,
        "role":u.role,
        "active":u.active,
        "email_verified":u.email_verified,
        "referral_code":u.referral_code,
        "created_at":u.created_at.isoformat(),
    }

@app.get("/api/v1/profile")
def get_profile(u=Depends(current_user),s:Session=Depends(db)):
    ensure_referral_code(u,s)
    return user_profile_json(u)

@app.put("/api/v1/profile")
def update_profile(x:ProfileUpdate,u=Depends(current_user),s:Session=Depends(db)):
    email=str(x.email).lower() if x.email else None
    duplicate=s.query(User).filter(func.lower(User.email)==email,User.id!=u.id).first() if email else None
    if duplicate:
        raise HTTPException(409,"Email already registered")
    if email!=(u.email or "").lower():
        u.email_verified=False
    u.name=x.full_name.strip()
    u.email=email
    phone=x.phone.strip()
    phone_digits=normalize_login_phone(phone)
    existing_phones=s.query(User.phone).filter(User.id!=u.id,User.phone!="").all()
    if any(normalize_login_phone(existing_phone[0])==phone_digits for existing_phone in existing_phones):
        raise HTTPException(409,"Mobile number already registered")
    u.phone=phone
    u.alternate_contact_phone=x.alternate_contact_phone.strip() or None
    u.preferred_contact_method=x.preferred_contact_method
    u.preferred_languages=json.dumps(x.preferred_languages,ensure_ascii=False)
    u.address_line1=x.address_line1.strip()
    u.address_line2=x.address_line2.strip()
    u.locality=x.locality.strip()
    u.city=x.city
    u.state=x.state
    u.postal_code=x.postal_code
    if u.role in {"PROVIDER","CUSTOMER_PROVIDER"}:
        provider=s.query(Provider).filter_by(user_id=u.id).first()
        if provider:
            provider.city=x.city
            provider.state=x.state
            provider.contact_phone=u.phone
            provider.alternate_contact_phone=u.alternate_contact_phone
    s.commit()
    s.refresh(u)
    return user_profile_json(u)

def preferences_json(preferences:UserPreferences):
    return {
        "email_notifications":preferences.email_notifications,
        "booking_updates":preferences.booking_updates,
        "shortlist_updates":preferences.shortlist_updates,
        "marketing_emails":preferences.marketing_emails,
        "updated_at":preferences.updated_at.isoformat(),
    }

@app.get("/api/v1/settings/notifications")
def get_notification_preferences(u=Depends(current_user),s:Session=Depends(db)):
    preferences=s.get(UserPreferences,u.id)
    if not preferences:
        preferences=UserPreferences(user_id=u.id)
        s.add(preferences)
        s.commit()
        s.refresh(preferences)
    return preferences_json(preferences)

@app.put("/api/v1/settings/notifications")
def update_notification_preferences(x:NotificationPreferencesIn,u=Depends(current_user),s:Session=Depends(db)):
    preferences=s.get(UserPreferences,u.id)
    if not preferences:
        preferences=UserPreferences(user_id=u.id)
        s.add(preferences)
    for key,value in x.model_dump().items():
        setattr(preferences,key,value)
    s.commit()
    s.refresh(preferences)
    return preferences_json(preferences)

@app.post("/api/v1/settings/password")
def change_password(x:PasswordChange,u=Depends(current_user),s:Session=Depends(db)):
    if not pwd.verify(x.current_password,u.password_hash):
        raise HTTPException(400,"Current password is incorrect")
    if pwd.verify(x.new_password,u.password_hash):
        raise HTTPException(400,"New password must be different from the current password")
    u.password_hash=pwd.hash(x.new_password)
    s.commit()
    return {"updated":True}

@app.get("/api/v1/providers")
def providers(q:str="",city:str="",state:str="",category:str="",verified:bool|None=None,pincode:str="",s:Session=Depends(db)):
    rows=s.query(Provider).join(User,Provider.user_id==User.id).filter(User.active.is_(True)).all()
    if pincode and not re.fullmatch(r"[1-9][0-9]{5}",pincode):
        raise HTTPException(422,"Enter a valid 6-digit Indian PIN code")
    if pincode or city or state:
        city_key=city.strip().casefold()
        city_aliases={
            "delhi":{"delhi","new delhi"},
            "new delhi":{"delhi","new delhi"},
            "bangalore":{"bangalore","bengaluru","bangalore north"},
            "bengaluru":{"bangalore","bengaluru","bangalore north"},
            "bangalore north":{"bangalore","bengaluru","bangalore north"},
            "hazaribagh":{"hazaribagh","hazaribag"},
            "hazaribag":{"hazaribagh","hazaribag"},
        }
        requested_cities=city_aliases.get(city_key,{city_key}) if city_key else set()
        requested_states={state.strip().casefold()} if state.strip() else set()
        rows=[
            provider for provider in rows
            if any(
                (not pincode or area.pincode==pincode)
                and area.enabled
                and (not requested_cities or area.location.city.strip().casefold() in requested_cities)
                and (not requested_states or area.location.state.strip().casefold() in requested_states)
                for area in provider.service_areas
            )
        ]
    if q: rows=[p for p in rows if q.lower() in (p.business_name+" "+p.description).lower()]
    if verified is not None: rows=[p for p in rows if p.verified==verified]
    if not rows:
        return []
    provider_ids=[p.id for p in rows]
    offers=s.query(ProviderOffering).filter(
        ProviderOffering.provider_id.in_(provider_ids)
    ).order_by(ProviderOffering.position,ProviderOffering.id).all()
    offerings_by_provider={}
    for offer in offers:
        offerings_by_provider.setdefault(offer.provider_id,[]).append(provider_offering_json(offer))
    if category:
        search_category=category.casefold()
        rows=[
            p for p in rows
            if search_category in p.category.casefold()
            or any(
                search_category in offer["category"].casefold()
                or search_category in offer["title"].casefold()
                for offer in offerings_by_provider.get(p.id,[])
            )
        ]
    portfolio_counts=dict(s.query(
        ProviderPortfolioImage.provider_id,
        func.count(ProviderPortfolioImage.id),
    ).filter(
        ProviderPortfolioImage.provider_id.in_([provider.id for provider in rows])
    ).group_by(ProviderPortfolioImage.provider_id).all()) if rows else {}
    return [
        {
            **provider_json(p),
            "portfolio_image_count":portfolio_counts.get(p.id,0),
            "offerings":offerings_by_provider.get(p.id,[]),
        }
        for p in rows
    ]

@app.get("/api/v1/providers/{pid}")
def provider(pid:int,s:Session=Depends(db)):
    p=s.get(Provider,pid)
    if not p or not s.query(User).filter_by(id=p.user_id,active=True).first(): raise HTTPException(404,"Provider not found")
    portfolio_image_count=s.query(ProviderPortfolioImage.id).filter_by(provider_id=p.id).count()
    return {
        **provider_json(p,include_logo=True),
        "portfolio_image_count":portfolio_image_count,
    }

@app.get("/api/v1/providers/{pid}/portfolio-images")
def public_provider_portfolio(pid:int,s:Session=Depends(db)):
    provider=s.get(Provider,pid)
    if not provider or not s.query(User).filter_by(id=provider.user_id,active=True).first():
        raise HTTPException(404,"Provider not found")
    images=s.query(ProviderPortfolioImage).filter_by(provider_id=pid).order_by(
        ProviderPortfolioImage.id.asc()
    ).all()
    return {"images":[
        {"id":image.id,"file_name":image.file_name,"image_data":image.image_data}
        for image in images
    ]}

@app.get("/api/v1/providers/{pid}/referrals")
def provider_referrals(pid:int,s:Session=Depends(db)):
    current=s.get(Provider,pid)
    if not current:
        raise HTTPException(404,"Provider not found")
    current_owner=s.query(User).filter_by(id=current.user_id,active=True).first()
    if not current_owner:
        raise HTTPException(404,"Provider not found")

    chain=[]
    seen_user_ids=set()
    owner=current_owner
    while owner and owner.id not in seen_user_ids and len(chain)<12:
        seen_user_ids.add(owner.id)
        linked_provider=s.query(Provider).filter_by(user_id=owner.id).first()
        is_public_provider=(
            linked_provider is not None
            and (
                owner.id == current_owner.id
                or owner.role in {"PROVIDER","CUSTOMER_PROVIDER"}
            )
        )
        chain.append({
            "provider_id":linked_provider.id if is_public_provider else None,
            "name":linked_provider.business_name if is_public_provider else "EventHub community member",
            "kind":"provider" if is_public_provider else "community",
        })
        if not owner.referred_by_user_id:
            break
        owner=s.get(User,owner.referred_by_user_id)
        if owner and not owner.active:
            break
    chain.reverse()

    referred_rows=s.query(Provider,User).join(
        User,Provider.user_id==User.id
    ).filter(
        User.referred_by_user_id==current_owner.id,
        User.id!=current_owner.id,
        User.active.is_(True),
        User.role.in_(("PROVIDER","CUSTOMER_PROVIDER")),
    ).order_by(Provider.created_at.desc()).all()
    referred_providers=[
        {"id":referred.id,"business_name":referred.business_name,"category":referred.category}
        for referred,_ in referred_rows
    ]
    return {"chain":chain,"referred_providers":referred_providers}

def validate_social_url(value:str,platform:str)->str:
    value=value.strip()
    if not value:
        return ""
    parsed=urlsplit(value)
    if parsed.scheme not in {"https","http"} or not parsed.netloc or any(char.isspace() for char in value):
        raise HTTPException(400,f"{platform} link must be a valid HTTP or HTTPS URL")
    return value

def validate_logo_data(value:str)->str:
    if not value:
        return ""
    try:
        header,payload=value.split(",",1)
        mime=header.removeprefix("data:").removesuffix(";base64")
        if header != f"data:{mime};base64" or mime not in {"image/png","image/jpeg","image/webp"}:
            raise ValueError("Unsupported image format")
        content=base64.b64decode(payload,validate=True)
    except (ValueError,binascii.Error):
        raise HTTPException(400,"Logo must be a valid PNG, JPEG, or WebP image")
    if len(content)>512*1024:
        raise HTTPException(400,"Logo image must be 512 KB or smaller")
    valid_image=(
        (mime=="image/png" and content.startswith(b"\x89PNG\r\n\x1a\n"))
        or (mime=="image/jpeg" and content.startswith(b"\xff\xd8\xff"))
        or (mime=="image/webp" and len(content)>=12 and content[:4]==b"RIFF" and content[8:12]==b"WEBP")
    )
    if not valid_image:
        raise HTTPException(400,"Uploaded file content does not match a supported image type")
    return value

def provider_json(p,include_logo=False):
    service_areas=[
        {
            "pincode":area.pincode,
            "city":area.location.city,
            "district":area.location.district,
            "state":area.location.state,
            "enabled":area.enabled,
        }
        for area in p.service_areas
    ]
    enabled_pincodes=[
        area["pincode"] for area in service_areas if area["enabled"]
    ]
    if not service_areas:
        enabled_pincodes=json.loads(p.service_pincodes or "[]")
    return {"id":p.id,"business_name":p.business_name,"category":p.category,"city":p.city,"state":p.state,"description":p.description,
            "business_title":p.business_title,"contact_email":p.contact_email,"contact_phone":"",
            "alternate_contact_phone":p.alternate_contact_phone,
            "instagram_url":p.instagram_url,"facebook_url":p.facebook_url,"youtube_url":p.youtube_url,
            "linkedin_url":p.linkedin_url,"website_url":p.website_url,
            "provider_type":p.provider_type,"service_radius":p.service_radius,"service_pincodes":enabled_pincodes,"service_areas":service_areas,"years_experience":p.years_experience,"starting_price":p.starting_price,"price_unit":p.price_unit,
            "logo_data":p.logo_data if include_logo else "","rating":p.rating,"review_count":p.review_count,"verified":p.verified,"verification_status":p.verification_status}

@app.get("/api/v1/provider/portfolio-images")
def provider_portfolio(u=Depends(current_user),s:Session=Depends(db)):
    if u.role not in {"PROVIDER","CUSTOMER_PROVIDER"}:
        raise HTTPException(403,"Provider role required")
    provider=s.query(Provider).filter_by(user_id=u.id).first()
    if not provider:
        raise HTTPException(404,"Provider profile not found")
    images=s.query(ProviderPortfolioImage).filter_by(provider_id=provider.id).order_by(
        ProviderPortfolioImage.id.asc()
    ).all()
    return {"images":[
        {"id":image.id,"file_name":image.file_name,"image_data":image.image_data}
        for image in images
    ]}

@app.put("/api/v1/provider/portfolio-images")
def update_provider_portfolio(
    x:ProviderPortfolioIn,
    u=Depends(current_user),
    s:Session=Depends(db),
):
    if u.role not in {"PROVIDER","CUSTOMER_PROVIDER"}:
        raise HTTPException(403,"Provider role required")
    provider=s.query(Provider).filter_by(user_id=u.id).first()
    if not provider:
        raise HTTPException(404,"Provider profile not found")
    s.query(ProviderPortfolioImage).filter_by(provider_id=provider.id).delete(
        synchronize_session=False
    )
    images=[
        ProviderPortfolioImage(
            provider_id=provider.id,
            file_name=image.file_name,
            image_data=image.image_data,
        )
        for image in x.images
    ]
    s.add_all(images)
    s.commit()
    return {"images":[
        {"id":image.id,"file_name":image.file_name,"image_data":image.image_data}
        for image in images
    ]}

def sync_provider_service_areas(
    s:Session,
    provider:Provider,
    submitted_areas:list[ProviderServiceAreaIn],
    legacy_pincodes:list[str],
):
    desired={}
    if submitted_areas:
        for item in submitted_areas:
            if item.pincode in desired:
                raise HTTPException(422,"A service PIN code can only be listed once")
            desired[item.pincode]=item.enabled
    else:
        desired={pincode:True for pincode in validate_service_pincodes(legacy_pincodes)}
    locations={
        location.pincode:location
        for location in s.query(PostalLocation).filter(
            PostalLocation.pincode.in_(list(desired))
        ).all()
    } if desired else {}
    missing=sorted(set(desired)-set(locations))
    if missing:
        raise HTTPException(
            422,
            f"Look up PIN code {missing[0]} before adding it to your service area",
        )
    existing={area.pincode:area for area in provider.service_areas}
    for pincode,area in existing.items():
        if pincode not in desired:
            s.delete(area)
    for pincode,enabled in desired.items():
        if pincode in existing:
            existing[pincode].enabled=enabled
        else:
            provider.service_areas.append(
                ProviderServiceArea(
                    pincode=pincode,
                    enabled=enabled,
                    location=locations[pincode],
                )
            )
    provider.service_pincodes=json.dumps(
        [pincode for pincode,enabled in desired.items() if enabled]
    )

def provider_offering_json(offer:ProviderOffering):
    return {
        "id":offer.id,
        "title":offer.title,
        "category":offer.category,
        "description":offer.description,
        "inclusions":offer.inclusions,
        "price":offer.price,
        "price_unit":offer.price_unit,
        "minimum_quantity":offer.minimum_quantity,
        "event_types":json.loads(offer.event_types or "[]"),
        "all_events":offer.all_events,
    }

def refresh_provider_rating(s:Session,p:Provider):
    reviews=s.query(Review).filter_by(provider_id=p.id,published=True).all()
    p.rating=round(sum(review.rating for review in reviews)/len(reviews),2) if reviews else 0
    p.review_count=len(reviews)

def require_customer(u:User):
    if u.role not in {"CUSTOMER","CUSTOMER_PROVIDER"}:
        raise HTTPException(403,"Customer account required")
    return u

def planner_shortlist_json(entry:PlannerShortlist,p:Provider,owner:User):
    return {
        "id":entry.id,
        "provider_id":p.id,
        "business_name":p.business_name,
        "provider_type":p.provider_type or p.category,
        "category":p.category,
        "city":p.city,
        "state":p.state,
        "description":p.description,
        "rating":p.rating,
        "review_count":p.review_count,
        "verification_status":p.verification_status,
        "provider_active":owner.active,
        "note":entry.note,
        "status":entry.status,
        "created_at":entry.created_at.isoformat(),
        "updated_at":entry.updated_at.isoformat(),
    }

@app.get("/api/v1/customer/shortlist")
def get_planner_shortlist(u=Depends(current_user),s:Session=Depends(db)):
    require_customer(u)
    rows=s.query(PlannerShortlist,Provider,User).join(
        Provider,PlannerShortlist.provider_id==Provider.id
    ).join(User,Provider.user_id==User.id).filter(
        PlannerShortlist.customer_id==u.id
    ).order_by(PlannerShortlist.created_at.desc()).all()
    return [planner_shortlist_json(entry,p,owner) for entry,p,owner in rows]

@app.post("/api/v1/customer/shortlist")
def add_to_planner_shortlist(x:PlannerShortlistIn,u=Depends(current_user),s:Session=Depends(db)):
    require_customer(u)
    p=s.get(Provider,x.provider_id)
    if not p or not s.query(User).filter_by(id=p.user_id,active=True).first():
        raise HTTPException(404,"Active provider not found")
    entry=s.query(PlannerShortlist).filter_by(customer_id=u.id,provider_id=p.id).first()
    if entry:
        entry.note=x.note.strip()
    else:
        entry=PlannerShortlist(customer_id=u.id,provider_id=p.id,note=x.note.strip())
        s.add(entry)
        s.add(ProviderNotification(
            provider_id=p.id,
            customer_id=u.id,
            notification_type="SHORTLIST",
        ))
    s.commit()
    s.refresh(entry)
    owner=s.get(User,p.user_id)
    return planner_shortlist_json(entry,p,owner)

@app.put("/api/v1/customer/shortlist/{provider_id}/note")
def update_planner_note(provider_id:int,x:PlannerShortlistNote,u=Depends(current_user),s:Session=Depends(db)):
    require_customer(u)
    entry=s.query(PlannerShortlist).filter_by(customer_id=u.id,provider_id=provider_id).first()
    if not entry:
        raise HTTPException(404,"Planner is not in your shortlist")
    entry.note=x.note.strip()
    s.commit()
    p=s.get(Provider,provider_id)
    owner=s.get(User,p.user_id)
    return planner_shortlist_json(entry,p,owner)

@app.patch("/api/v1/customer/shortlist/{provider_id}/status")
def update_planner_status(provider_id:int,status:str=Query(...),u=Depends(current_user),s:Session=Depends(db)):
    require_customer(u)
    if status not in {"SHORTLISTED","SELECTED"}:
        raise HTTPException(400,"Status must be SHORTLISTED or SELECTED")
    entry=s.query(PlannerShortlist).filter_by(customer_id=u.id,provider_id=provider_id).first()
    if not entry:
        raise HTTPException(404,"Planner is not in your shortlist")
    p=s.get(Provider,provider_id)
    owner=s.get(User,p.user_id)
    if status=="SELECTED" and not owner.active:
        raise HTTPException(409,"This provider account is disabled and cannot be selected")
    if status=="SELECTED":
        s.query(PlannerShortlist).filter(
            PlannerShortlist.customer_id==u.id,
            PlannerShortlist.status=="SELECTED",
            PlannerShortlist.provider_id!=provider_id,
        ).update({"status":"SHORTLISTED"},synchronize_session=False)
    entry.status=status
    s.commit()
    return planner_shortlist_json(entry,p,owner)

@app.delete("/api/v1/customer/shortlist/{provider_id}")
def remove_from_planner_shortlist(provider_id:int,u=Depends(current_user),s:Session=Depends(db)):
    require_customer(u)
    entry=s.query(PlannerShortlist).filter_by(customer_id=u.id,provider_id=provider_id).first()
    if not entry:
        raise HTTPException(404,"Planner is not in your shortlist")
    s.delete(entry)
    s.commit()
    return {"removed":True,"provider_id":provider_id}

@app.get("/api/v1/provider/notifications")
def provider_notifications(u=Depends(current_user),s:Session=Depends(db)):
    if u.role not in {"PROVIDER","CUSTOMER_PROVIDER"}:
        raise HTTPException(403,"Provider role required")
    p=s.query(Provider).filter_by(user_id=u.id).first()
    if not p:
        raise HTTPException(404,"Provider profile not found")
    rows=s.query(ProviderNotification,User,Event).join(
        User,ProviderNotification.customer_id==User.id
    ).outerjoin(
        Event,ProviderNotification.event_id==Event.id
    ).filter(
        ProviderNotification.provider_id==p.id,
        User.active.is_(True),
    ).order_by(
        ProviderNotification.created_at.desc(),
        ProviderNotification.id.desc(),
    ).limit(100).all()
    return [{
        "id":notification.id,
        "notification_type":notification.notification_type,
        "customer_name":customer.name,
        "event_id":event.id if event else None,
        "event_type":event.event_type if event else None,
        "event_date":str(event.event_date) if event else None,
        "city":event.city if event else None,
        "state":event.state if event else None,
        "created_at":notification.created_at.isoformat(),
        "read_at":notification.read_at.isoformat() if notification.read_at else None,
    } for notification,customer,event in rows]

@app.patch("/api/v1/provider/notifications/{notification_id}/read")
def mark_provider_notification_read(
    notification_id:int,
    u=Depends(current_user),
    s:Session=Depends(db),
):
    if u.role not in {"PROVIDER","CUSTOMER_PROVIDER"}:
        raise HTTPException(403,"Provider role required")
    p=s.query(Provider).filter_by(user_id=u.id).first()
    if not p:
        raise HTTPException(404,"Provider profile not found")
    notification=s.query(ProviderNotification).filter_by(
        id=notification_id,
        provider_id=p.id,
    ).first()
    if not notification:
        raise HTTPException(404,"Notification not found")
    if notification.read_at is None:
        notification.read_at=datetime.utcnow()
        s.commit()
    return {"id":notification.id,"read_at":notification.read_at.isoformat()}

@app.put("/api/v1/provider/profile")
def update_provider(x:ProviderIn,u=Depends(current_user),s:Session=Depends(db)):
    if u.role not in {"PROVIDER","CUSTOMER_PROVIDER"}: raise HTTPException(403,"Provider role required")
    p=s.query(Provider).filter_by(user_id=u.id).first()
    if not p: raise HTTPException(404,"Provider profile not found")
    has_active_service_area = (
        any(area.enabled for area in x.service_areas)
        if x.service_areas
        else bool(x.service_pincodes)
    )
    if not has_active_service_area:
        raise HTTPException(422,"Keep at least one active service PIN code on your profile")
    data=x.model_dump(exclude={"contact_email","contact_phone","alternate_contact_phone","service_pincodes","service_areas"})
    data["logo_data"]=validate_logo_data(data["logo_data"])
    for field,platform in (("instagram_url","Instagram"),("facebook_url","Facebook"),("youtube_url","YouTube"),("linkedin_url","LinkedIn"),("website_url","Website")):
        data[field]=validate_social_url(data[field],platform)
    for k,v in data.items(): setattr(p,k,v)
    sync_provider_service_areas(s,p,x.service_areas,x.service_pincodes)
    p.contact_email=str(x.contact_email).lower() if x.contact_email else None
    p.contact_phone=u.phone
    if x.alternate_contact_phone is not None:
        u.alternate_contact_phone=x.alternate_contact_phone.strip() or None
    p.alternate_contact_phone=u.alternate_contact_phone
    p.provider_type=p.category
    p.verification_status="PENDING"; p.verified=False
    s.commit(); return provider_json(p,include_logo=True)

@app.post("/api/v1/provider/profile")
def create_provider_profile(x:ProviderIn,u=Depends(current_user),s:Session=Depends(db)):
    if u.role not in {"CUSTOMER","CUSTOMER_PROVIDER"}:
        raise HTTPException(403,"Customer account required to add a provider profile")
    if s.query(Provider).filter_by(user_id=u.id).first():
        raise HTTPException(409,"A provider profile already exists for this account")
    data=x.model_dump()
    data["business_name"]=data["business_name"].strip()
    data["category"]=data["category"].strip()
    data["city"]=data["city"].strip()
    data["state"]=data["state"].strip()
    u.alternate_contact_phone=(x.alternate_contact_phone or "").strip() or None
    if not data["business_name"] or not data["category"] or not data["city"] or not data["state"]:
        raise HTTPException(400,"Business name, service, city, and state are required")
    has_active_service_area = (
        any(area.enabled for area in x.service_areas)
        if x.service_areas
        else bool(x.service_pincodes)
    )
    if not has_active_service_area:
        raise HTTPException(422,"Add at least one active service PIN code")
    data["logo_data"]=validate_logo_data(data["logo_data"])
    data["service_pincodes"]=json.dumps(data["service_pincodes"])
    for field,platform in (("instagram_url","Instagram"),("facebook_url","Facebook"),("youtube_url","YouTube"),("linkedin_url","LinkedIn"),("website_url","Website")):
        data[field]=validate_social_url(data[field],platform)
    provider=Provider(
        user_id=u.id,
        business_name=data["business_name"],
        business_title=data["business_title"].strip(),
        contact_email=str(x.contact_email).strip().lower() if x.contact_email else None,
        contact_phone=(x.contact_phone if x.contact_phone is not None else u.phone).strip(),
        alternate_contact_phone=u.alternate_contact_phone,
        logo_data=data["logo_data"],
        instagram_url=data["instagram_url"],
        facebook_url=data["facebook_url"],
        youtube_url=data["youtube_url"],
        linkedin_url=data["linkedin_url"],
        website_url=data["website_url"],
        category=data["category"],
        provider_type=data["category"],
        city=data["city"],
        state=data["state"],
        description=data["description"].strip(),
        service_radius=data["service_radius"],
        service_pincodes=data["service_pincodes"],
        years_experience=data["years_experience"],
        starting_price=data["starting_price"],
        price_unit=data["price_unit"].strip() or "event",
        verification_status="PENDING",
        verified=False,
    )
    u.role="CUSTOMER_PROVIDER"
    u.city=data["city"]
    u.state=data["state"]
    s.add(provider)
    s.flush()
    sync_provider_service_areas(s,provider,x.service_areas,x.service_pincodes)
    s.commit()
    s.refresh(provider)
    s.refresh(u)
    return {
        "provider":provider_json(provider,include_logo=True),
        "user":user_profile_json(u),
    }

@app.get("/api/v1/provider/profile")
def get_provider_profile(u=Depends(current_user),s:Session=Depends(db)):
    if u.role not in {"PROVIDER","CUSTOMER_PROVIDER"}: raise HTTPException(403,"Provider role required")
    p=s.query(Provider).filter_by(user_id=u.id).first()
    if not p: raise HTTPException(404,"Provider profile not found")
    return provider_json(p,include_logo=True)

@app.get("/api/v1/postal-locations/search")
def search_postal_locations(q:str=Query(min_length=2,max_length=80),s:Session=Depends(db)):
    query=q.strip()
    if len(query)<2:
        raise HTTPException(422,"Enter at least 2 characters of a city name")
    postal_query={
        "bengaluru":"Bangalore",
        "bombay":"Mumbai",
        "madras":"Chennai",
        "calcutta":"Kolkata",
        "mysore":"Mysuru",
        "cochin":"Kochi",
        "gurgaon":"Gurugram",
        "allahabad":"Prayagraj",
    }.get(query.casefold(),query)
    locations=s.query(PostalLocation).filter(
        (PostalLocation.city.ilike(f"%{postal_query}%"))
        | (PostalLocation.district.ilike(f"%{postal_query}%"))
    ).order_by(PostalLocation.city,PostalLocation.state,PostalLocation.pincode).limit(25).all()
    if locations:
        return [
            {
                "pincode":location.pincode,
                "city":location.city,
                "district":location.district,
                "state":location.state,
            }
            for location in locations
        ]
    try:
        with urlopen(
            f"https://api.postalpincode.in/postoffice/{quote(postal_query,safe='')}",
            timeout=8,
        ) as response:
            result=json.loads(response.read(1_000_000))
    except (HTTPError,URLError,TimeoutError,OSError,json.JSONDecodeError) as error:
        raise HTTPException(502,"City lookup is temporarily unavailable") from error
    offices=(
        result[0].get("PostOffice")
        if isinstance(result,list) and result and result[0].get("Status")=="Success"
        else None
    )
    matches={}
    for office in offices or []:
        pincode=str(office.get("Pincode") or "")
        if (
            office.get("Country")!="India"
            or not re.fullmatch(r"[1-9][0-9]{5}",pincode)
        ):
            continue
        city=(office.get("Block") or office.get("Name") or "").strip()
        state=(office.get("State") or "").strip()
        if city and state and pincode not in matches:
            matches[pincode]={
                "pincode":pincode,
                "city":city,
                "district":(office.get("District") or "").strip(),
                "state":state,
            }
    if not matches:
        raise HTTPException(404,"No Indian city or postal locations matched that search")
    return sorted(
        matches.values(),
        key=lambda location:(location["city"].casefold(),location["state"].casefold(),location["pincode"]),
    )[:25]

@app.get("/api/v1/postal-locations/{pincode}")
def postal_location(pincode:str,s:Session=Depends(db)):
    if not re.fullmatch(r"[1-9][0-9]{5}",pincode):
        raise HTTPException(422,"Enter a valid 6-digit Indian PIN code")
    location=s.get(PostalLocation,pincode)
    if location:
        return {
            "pincode":location.pincode,
            "city":location.city,
            "district":location.district,
            "state":location.state,
        }
    try:
        with urlopen(
            f"https://api.postalpincode.in/pincode/{pincode}",
            timeout=8,
        ) as response:
            result=json.loads(response.read(1_000_000))
    except (HTTPError,URLError,TimeoutError,OSError,json.JSONDecodeError) as error:
        raise HTTPException(502,"PIN-code lookup is temporarily unavailable") from error
    offices=(
        result[0].get("PostOffice")
        if isinstance(result,list) and result and result[0].get("Status")=="Success"
        else None
    )
    offices=[office for office in offices or [] if office.get("Country")=="India"]
    if not offices:
        raise HTTPException(404,"No Indian postal location was found for this PIN code")
    office=next(
        (item for item in offices if item.get("DeliveryStatus")=="Delivery"),
        offices[0],
    )
    city=(office.get("Block") or office.get("Name") or "").strip()
    district=(office.get("District") or "").strip()
    state=(office.get("State") or "").strip()
    if not city or not state:
        raise HTTPException(502,"The postal directory returned incomplete location details")
    location=PostalLocation(
        pincode=pincode,
        city=city,
        district=district,
        state=state,
    )
    s.add(location)
    s.commit()
    return {
        "pincode":location.pincode,
        "city":location.city,
        "district":location.district,
        "state":location.state,
    }

@app.get("/api/v1/providers/{pid}/offerings")
def public_provider_offerings(pid:int,s:Session=Depends(db)):
    p=s.get(Provider,pid)
    if not p or not s.query(User).filter_by(id=p.user_id,active=True).first():
        raise HTTPException(404,"Provider not found")
    offers=s.query(ProviderOffering).filter_by(provider_id=p.id).order_by(ProviderOffering.position,ProviderOffering.id).all()
    return [provider_offering_json(offer) for offer in offers]

@app.get("/api/v1/provider/offerings")
def get_provider_offerings(u=Depends(current_user),s:Session=Depends(db)):
    if u.role not in {"PROVIDER","CUSTOMER_PROVIDER"}:
        raise HTTPException(403,"Provider role required")
    p=s.query(Provider).filter_by(user_id=u.id).first()
    if not p: raise HTTPException(404,"Provider profile not found")
    offers=s.query(ProviderOffering).filter_by(provider_id=p.id).order_by(ProviderOffering.position,ProviderOffering.id).all()
    return [provider_offering_json(offer) for offer in offers]

@app.put("/api/v1/provider/offerings")
def replace_provider_offerings(x:ProviderOfferingsIn,u=Depends(current_user),s:Session=Depends(db)):
    if u.role not in {"PROVIDER","CUSTOMER_PROVIDER"}:
        raise HTTPException(403,"Provider role required")
    p=s.query(Provider).filter_by(user_id=u.id).first()
    if not p: raise HTTPException(404,"Provider profile not found")
    for item in x.offerings:
        if item.all_events and item.event_types:
            raise HTTPException(422,"Choose either all event types or specific event types for each offering.")
        if not item.all_events and not item.event_types:
            raise HTTPException(422,"Choose at least one event type or select All event types for each offering.")
    s.query(ProviderOffering).filter_by(provider_id=p.id).delete(synchronize_session=False)
    for position,item in enumerate(x.offerings):
        s.add(ProviderOffering(
            provider_id=p.id,
            title=item.title,
            category=item.category,
            description=item.description.strip(),
            inclusions=item.inclusions.strip(),
            price=item.price,
            price_unit=item.price_unit,
            minimum_quantity=item.minimum_quantity,
            event_types=json.dumps(item.event_types,ensure_ascii=False),
            all_events=item.all_events,
            position=position,
        ))
    s.commit()
    offers=s.query(ProviderOffering).filter_by(provider_id=p.id).order_by(ProviderOffering.position,ProviderOffering.id).all()
    return [provider_offering_json(offer) for offer in offers]

@app.post("/api/v1/providers/{pid}/messages")
def send_provider_message(pid:int,x:ProviderMessageIn,u=Depends(current_user),s:Session=Depends(db)):
    require_customer(u)
    p=s.get(Provider,pid)
    if not p or not s.query(User).filter_by(id=p.user_id,active=True).first():
        raise HTTPException(404,"Provider not found")
    if p.user_id==u.id:
        raise HTTPException(400,"You cannot message your own provider profile")
    message=SupportMessage(
        customer_id=u.id,
        provider_id=p.id,
        sender_id=u.id,
        message=x.message,
    )
    s.add(message)
    s.add(ProviderNotification(
        provider_id=p.id,
        customer_id=u.id,
        notification_type="CUSTOMER_MESSAGE",
    ))
    s.commit()
    s.refresh(message)
    return {"id":message.id,"message":"Your message was sent to the provider."}

def support_message_json(message:SupportMessage,s:Session):
    sender=s.get(User,message.sender_id) if message.sender_id is not None else None
    return {
        "id":message.id,
        "customer_id":message.customer_id,
        "provider_id":message.provider_id,
        "sender_id":message.sender_id,
        "sender_name":sender.name if sender else (message.guest_name or "Guest visitor"),
        "sender_role":sender.role if sender else ("GUEST" if message.guest_session_hash else "UNKNOWN"),
        "message":message.message,
        "created_at":message.created_at.isoformat(),
    }

@app.get("/api/v1/support/messages")
def customer_support_messages(provider_id:int|None=None,u=Depends(current_user),s:Session=Depends(db)):
    require_customer(u)
    if provider_id is not None and not s.get(Provider,provider_id):
        raise HTTPException(404,"Provider not found")
    query=s.query(SupportMessage).filter(SupportMessage.customer_id==u.id)
    if provider_id is None:
        query=query.filter(SupportMessage.provider_id.is_(None))
    else:
        query=query.filter(SupportMessage.provider_id==provider_id)
    messages=[support_message_json(message,s) for message in query.all()]
    if provider_id is not None:
        legacy_rows=s.query(ProviderMessage).filter_by(
            provider_id=provider_id,
            customer_id=u.id,
        ).all()
        messages.extend({
            "id":f"legacy-provider-{message.id}",
            "customer_id":message.customer_id,
            "provider_id":message.provider_id,
            "sender_id":message.customer_id,
            "sender_name":u.name,
            "sender_role":u.role,
            "message":message.message,
            "created_at":message.created_at.isoformat(),
        } for message in legacy_rows)
    return sorted(messages,key=lambda message:(message["created_at"],str(message["id"])))

@app.post("/api/v1/support/messages")
def send_customer_support_message(x:SupportMessageIn,u=Depends(current_user),s:Session=Depends(db)):
    require_customer(u)
    if x.provider_id is not None and not s.get(Provider,x.provider_id):
        raise HTTPException(404,"Provider not found")
    message=SupportMessage(
        customer_id=u.id,
        provider_id=x.provider_id,
        sender_id=u.id,
        message=x.message,
    )
    s.add(message)
    s.commit()
    s.refresh(message)
    return support_message_json(message,s)

def guest_support_session_hash(guest_session:str)->str:
    if not re.fullmatch(r"[a-fA-F0-9-]{36}",guest_session):
        raise HTTPException(400,"A valid guest chat session is required.")
    return hashlib.sha256(guest_session.lower().encode()).hexdigest()

@app.get("/api/v1/support/guest-messages")
def guest_support_messages(
    guest_session:str=Header(default="",alias="X-Guest-Session"),
    s:Session=Depends(db),
):
    session_hash=guest_support_session_hash(guest_session)
    messages=s.query(SupportMessage).filter(
        SupportMessage.guest_session_hash==session_hash,
        SupportMessage.customer_id.is_(None),
        SupportMessage.provider_id.is_(None),
    ).order_by(SupportMessage.created_at.asc(),SupportMessage.id.asc()).all()
    return [support_message_json(message,s) for message in messages]

@app.post("/api/v1/support/guest-messages")
def send_guest_support_message(
    x:SupportMessageIn,
    guest_session:str=Header(default="",alias="X-Guest-Session"),
    s:Session=Depends(db),
):
    session_hash=guest_support_session_hash(guest_session)
    hour_ago=datetime.utcnow()-timedelta(hours=1)
    recent_count=s.query(SupportMessage.id).filter(
        SupportMessage.guest_session_hash==session_hash,
        SupportMessage.sender_id.is_(None),
        SupportMessage.created_at>=hour_ago,
    ).count()
    if recent_count>=30:
        raise HTTPException(429,"Guest chat message limit reached. Please try again later.")
    message=SupportMessage(
        customer_id=None,
        provider_id=None,
        sender_id=None,
        guest_session_hash=session_hash,
        guest_name="Guest visitor",
        message=x.message,
    )
    s.add(message)
    s.commit()
    s.refresh(message)
    return support_message_json(message,s)

@app.get("/api/v1/provider/messages")
def provider_messages(
    customer_id:int|None=None,
    u=Depends(current_user),
    s:Session=Depends(db),
):
    if u.role not in {"PROVIDER","CUSTOMER_PROVIDER"}:
        raise HTTPException(403,"Provider role required")
    p=s.query(Provider).filter_by(user_id=u.id).first()
    if not p:
        raise HTTPException(404,"Provider profile not found")
    if customer_id is not None:
        customer=s.query(User).filter_by(id=customer_id,active=True).first()
        has_direct_history=s.query(SupportMessage.id).filter_by(
            provider_id=p.id,
            customer_id=customer_id,
        ).first() or s.query(ProviderMessage.id).filter_by(
            provider_id=p.id,
            customer_id=customer_id,
        ).first()
        has_assigned_request=s.query(QuoteRequest.id).filter_by(
            provider_id=p.id,
            customer_id=customer_id,
        ).first()
        if not customer or not (has_direct_history or has_assigned_request):
            raise HTTPException(404,"Customer conversation not found")

    support_query=s.query(SupportMessage,User).join(
        User,SupportMessage.customer_id==User.id
    ).filter(
        SupportMessage.provider_id==p.id,
        User.active.is_(True),
    )
    legacy_query=s.query(ProviderMessage,User).join(
        User,ProviderMessage.customer_id==User.id
    ).filter(
        ProviderMessage.provider_id==p.id,
        User.active.is_(True),
    )
    if customer_id is not None:
        support_query=support_query.filter(SupportMessage.customer_id==customer_id)
        legacy_query=legacy_query.filter(ProviderMessage.customer_id==customer_id)

    messages=[]
    for message,customer in support_query.all():
        sender=s.get(User,message.sender_id)
        messages.append({
            "id":message.id,
            "customer_id":message.customer_id,
            "customer_name":customer.name,
            "sender_id":message.sender_id,
            "sender_name":sender.name if sender else "Unavailable account",
            "sender_role":sender.role if sender else "UNKNOWN",
            "message":message.message,
            "created_at":message.created_at.isoformat(),
        })
    messages.extend({
        "id":f"legacy-provider-{message.id}",
        "customer_id":message.customer_id,
        "customer_name":customer.name,
        "sender_id":message.customer_id,
        "sender_name":customer.name,
        "sender_role":customer.role,
        "message":message.message,
        "created_at":message.created_at.isoformat(),
    } for message,customer in legacy_query.all())
    return sorted(messages,key=lambda message:(message["created_at"],str(message["id"])))

@app.post("/api/v1/provider/messages/{customer_id}")
def reply_to_provider_customer(
    customer_id:int,
    x:ProviderMessageIn,
    u=Depends(current_user),
    s:Session=Depends(db),
):
    if u.role not in {"PROVIDER","CUSTOMER_PROVIDER"}:
        raise HTTPException(403,"Provider role required")
    p=s.query(Provider).filter_by(user_id=u.id).first()
    if not p:
        raise HTTPException(404,"Provider profile not found")
    customer=s.query(User).filter_by(id=customer_id,active=True).first()
    has_direct_history=s.query(SupportMessage.id).filter_by(
        provider_id=p.id,
        customer_id=customer_id,
    ).first() or s.query(ProviderMessage.id).filter_by(
        provider_id=p.id,
        customer_id=customer_id,
    ).first()
    has_assigned_request=s.query(QuoteRequest.id).filter_by(
        provider_id=p.id,
        customer_id=customer_id,
    ).first()
    if not customer or not (has_direct_history or has_assigned_request):
        raise HTTPException(404,"Customer conversation not found")
    message=SupportMessage(
        customer_id=customer_id,
        provider_id=p.id,
        sender_id=u.id,
        message=x.message,
    )
    s.add(message)
    s.commit()
    s.refresh(message)
    return support_message_json(message,s)

def event_image_json(image:EventImage):
    return {"file_name":image.file_name,"image_data":image.image_data}

@app.get("/api/v1/provider/enquiries")
def enquiries(u=Depends(current_user),s:Session=Depends(db)):
    if u.role not in {"PROVIDER","CUSTOMER_PROVIDER"}:
        raise HTTPException(403,"Provider role required")
    p=s.query(Provider).filter_by(user_id=u.id).first()
    if not p: raise HTTPException(404,"Provider profile not found")
    rs=s.query(QuoteRequest).filter_by(provider_id=p.id).order_by(QuoteRequest.created_at.desc()).all()
    out=[]
    for r in rs:
        e=s.get(Event,r.event_id)
        q=s.query(Quote).filter_by(request_id=r.id).order_by(Quote.created_at.desc(),Quote.id.desc()).first()
        quote_history=s.query(Quote).filter_by(request_id=r.id).order_by(Quote.created_at.asc(),Quote.id.asc()).all()
        requirements=s.query(Requirement).filter_by(event_id=e.id).all()
        event_image_count=s.query(EventImage.id).filter_by(event_id=e.id).count()
        customer=s.get(User,r.customer_id)
        if not customer or not customer.active:
            continue
        out.append({"id":r.id,"event_id":r.event_id,"customer_id":customer.id,"customer_name":customer.name,
                    "event_type":e.event_type,"city":e.city,"state":e.state,"event_date":str(e.event_date),
                    "guests":e.guests,"budget":e.budget,"details":r.details,
                    "event_image_count":event_image_count,
                    "services":[item.service_name for item in requirements],"status":r.status,
                    "created_at":r.created_at.isoformat(),
                    "quote_history":[quote_json(item) for item in quote_history],
                    "quote":None if not q else {
                        "id":q.id,"amount":q.amount,"unit":q.unit,"notes":q.notes,"status":q.status,
                        "service_items":json.loads(q.service_items or "[]"),
                    }})
    return out

def quote_json(quote:Quote):
    return {
        "id":quote.id,
        "amount":quote.amount,
        "unit":quote.unit,
        "notes":quote.notes,
        "status":quote.status,
        "service_items":json.loads(quote.service_items or "[]"),
        "created_at":quote.created_at.isoformat(),
    }

def authorized_quote_request(request_id:int,u:User,s:Session):
    request=s.get(QuoteRequest,request_id)
    if not request:
        raise HTTPException(404,"Event request not found")
    if u.id==request.customer_id:
        return request
    provider=s.query(Provider).filter_by(user_id=u.id).first()
    if provider and provider.id==request.provider_id:
        return request
    raise HTTPException(404,"Event request not found")

def quote_conversation_json(request:QuoteRequest,s:Session):
    rows=s.query(QuoteNegotiationMessage,User).join(
        User,QuoteNegotiationMessage.sender_id==User.id
    ).filter(
        QuoteNegotiationMessage.request_id==request.id
    ).order_by(
        QuoteNegotiationMessage.created_at.asc(),
        QuoteNegotiationMessage.id.asc(),
    ).all()
    quotes=s.query(Quote).filter_by(request_id=request.id).order_by(
        Quote.created_at.asc(),Quote.id.asc()
    ).all()
    return {
        "request_id":request.id,
        "status":request.status,
        "messages":[{
            "id":message.id,
            "sender_id":message.sender_id,
            "sender_name":sender.name,
            "sender_role":sender.role,
            "sender_side":"CUSTOMER" if message.sender_id==request.customer_id else "PROVIDER",
            "message":message.message,
            "proposed_amount":message.proposed_amount,
            "created_at":message.created_at.isoformat(),
        } for message,sender in rows],
        "quotes":[quote_json(quote) for quote in quotes],
    }

@app.get("/api/v1/quote-requests/{rid}/conversation")
def get_quote_conversation(rid:int,u=Depends(current_user),s:Session=Depends(db)):
    request=authorized_quote_request(rid,u,s)
    return quote_conversation_json(request,s)

@app.post("/api/v1/quote-requests/{rid}/conversation")
def send_quote_conversation_message(
    rid:int,
    x:QuoteNegotiationMessageIn,
    u=Depends(current_user),
    s:Session=Depends(db),
):
    request=authorized_quote_request(rid,u,s)
    if request.status=="ACCEPTED":
        raise HTTPException(409,"This quote has been finalized; the conversation is read-only.")
    if x.proposed_amount is not None and u.id!=request.customer_id:
        raise HTTPException(403,"Only the customer can send a target price.")
    message=QuoteNegotiationMessage(
        request_id=request.id,
        sender_id=u.id,
        message=x.message,
        proposed_amount=x.proposed_amount,
    )
    request.status="NEGOTIATING"
    s.add(message)
    if u.id==request.customer_id:
        s.add(ProviderNotification(
            provider_id=request.provider_id,
            customer_id=request.customer_id,
            event_id=request.event_id,
            notification_type="CUSTOMER_MESSAGE",
        ))
    s.commit()
    s.refresh(message)
    return {"id":message.id,"status":request.status}

@app.post("/api/v1/quote-requests/{rid}/accept")
def accept_quote(rid:int,u=Depends(current_user),s:Session=Depends(db)):
    require_customer(u)
    request=s.query(QuoteRequest).filter_by(id=rid,customer_id=u.id).first()
    if not request:
        raise HTTPException(404,"Event request not found")
    if request.status=="ACCEPTED":
        existing=s.query(Booking).filter_by(quote_id=(
            s.query(Quote.id).filter_by(request_id=request.id).order_by(
                Quote.created_at.desc(),Quote.id.desc()
            ).limit(1).scalar_subquery()
        )).first()
        return {"status":"ACCEPTED","booking_id":existing.id if existing else None}
    quote=s.query(Quote).filter_by(request_id=request.id).order_by(
        Quote.created_at.desc(),Quote.id.desc()
    ).first()
    if not quote:
        raise HTTPException(409,"The provider has not sent a quote yet.")
    if quote.status not in {"OFFERED","SUBMITTED"}:
        raise HTTPException(409,"Only the latest active quote can be accepted.")
    quote.status="ACCEPTED"
    request.status="ACCEPTED"
    booking=Booking(
        event_id=request.event_id,
        quote_id=quote.id,
        customer_id=u.id,
        provider_id=request.provider_id,
        amount=quote.amount,
        status="CONFIRMED",
    )
    s.add(booking)
    s.commit()
    s.refresh(booking)
    return {"status":request.status,"booking_id":booking.id}

@app.post("/api/v1/customer/events")
def create_customer_event(x:EventRequestIn,u=Depends(current_user),s:Session=Depends(db)):
    require_customer(u)
    if x.event_date < date.today():
        raise HTTPException(400,"Event date cannot be in the past")
    if x.publish_gallery and not (x.gallery_image or x.album_url):
        raise HTTPException(422,"Add a cover image or album link before publishing the event gallery")
    provider_ids=list(dict.fromkeys(x.provider_ids))
    providers=s.query(Provider).join(User,Provider.user_id==User.id).filter(
        Provider.id.in_(provider_ids),User.active.is_(True)
    ).all()
    if len(providers)!=len(provider_ids):
        raise HTTPException(404,"One or more selected providers are unavailable")
    event=Event(
        customer_id=u.id,
        event_type=x.event_type.strip(),
        city=x.city.strip(),
        state=x.state.strip(),
        event_date=x.event_date,
        guests=x.guests,
        budget=x.budget,
        status="OPEN",
    )
    s.add(event)
    s.flush()
    for image in x.event_images:
        s.add(EventImage(
            event_id=event.id,
            file_name=image.file_name,
            image_data=image.image_data,
        ))
    gallery=None
    if x.publish_gallery:
        gallery=EventGallery(
            event_id=event.id,
            public_id=secrets.token_urlsafe(24),
            image_data=x.gallery_image,
            album_url=x.album_url,
        )
        s.add(gallery)
    requested_services=list(dict.fromkeys(service.strip() for service in x.services if service.strip()))
    for service_name in requested_services:
        s.add(Requirement(event_id=event.id,service_name=service_name,details=x.details.strip()))
    contact_preferences=[]
    if u.preferred_contact_method:
        contact_preferences.append(f"Preferred contact method: {u.preferred_contact_method}")
    preferred_languages=json.loads(u.preferred_languages or "[]")
    if preferred_languages:
        contact_preferences.append(f"Comfortable languages: {', '.join(preferred_languages)}")
    request_details="\n".join(
        part for part in (
            f"Venue / location details: {x.venue.strip()}" if x.venue.strip() else "",
            f"Additional event details: {x.details.strip()}" if x.details.strip() else "",
            "Customer contact preferences (shared for this request):\n" + "\n".join(contact_preferences) if contact_preferences else "",
        ) if part
    )
    requests=[]
    for provider in providers:
        quote_request=QuoteRequest(
            event_id=event.id,
            provider_id=provider.id,
            customer_id=u.id,
            details=request_details,
            status="PENDING",
        )
        s.add(quote_request)
        s.add(ProviderNotification(
            provider_id=provider.id,
            customer_id=u.id,
            event_id=event.id,
            notification_type="EVENT_PLAN",
        ))
        requests.append({"provider_id":provider.id,"business_name":provider.business_name,"status":"PENDING"})
    s.commit()
    return {
        "event_id":event.id,
        "event_type":event.event_type,
        "gallery_path":f"/gallery/{gallery.public_id}" if gallery else "",
        "requests":requests,
        "message":f"Your event details were sent to {len(requests)} provider(s).",
    }

@app.get("/api/v1/public/event-galleries/{public_id}")
def public_event_gallery(public_id:str,s:Session=Depends(db)):
    gallery=s.query(EventGallery).filter_by(public_id=public_id).first()
    if not gallery:
        raise HTTPException(404,"Public event gallery not found")
    event=s.get(Event,gallery.event_id)
    if not event:
        raise HTTPException(404,"Public event gallery not found")
    return {
        "event_type":event.event_type,
        "city":event.city,
        "state":event.state,
        "image_data":gallery.image_data,
        "album_url":gallery.album_url,
    }

@app.get("/api/v1/customer/events")
def customer_events(u=Depends(current_user),s:Session=Depends(db)):
    require_customer(u)
    events=s.query(Event).filter_by(customer_id=u.id).order_by(Event.id.desc()).all()
    result=[]
    for event in events:
        gallery=s.query(EventGallery).filter_by(event_id=event.id).first()
        event_image_count=s.query(EventImage.id).filter_by(event_id=event.id).count()
        requirements=s.query(Requirement).filter_by(event_id=event.id).all()
        requests=s.query(QuoteRequest).filter_by(event_id=event.id,customer_id=u.id).all()
        provider_responses=[]
        for request in requests:
            provider=s.get(Provider,request.provider_id)
            quotes=s.query(Quote).filter_by(request_id=request.id).order_by(
                Quote.created_at.asc(),Quote.id.asc()
            ).all()
            quote=quotes[-1] if quotes else None
            provider_responses.append({
                "request_id":request.id,
                "provider_id":request.provider_id,
                "business_name":provider.business_name if provider else "Provider unavailable",
                "status":request.status,
                "quote":None if not quote else {
                    "amount":quote.amount,
                    "unit":quote.unit,
                    "notes":quote.notes,
                    "status":quote.status,
                    "service_items":json.loads(quote.service_items or "[]"),
                },
                "quote_history":[quote_json(item) for item in quotes],
            })
        result.append({
            "id":event.id,
            "event_type":event.event_type,
            "city":event.city,
            "state":event.state,
            "event_date":str(event.event_date),
            "guests":event.guests,
            "budget":event.budget,
            "status":event.status,
            "gallery_path":f"/gallery/{gallery.public_id}" if gallery else "",
            "event_image_count":event_image_count,
            "details":requests[0].details if requests else "",
            "services":[item.service_name for item in requirements],
            "provider_ids":[request.provider_id for request in requests],
            "providers":provider_responses,
        })
    return result

@app.get("/api/v1/events/{event_id}/images")
def get_event_images(event_id:int,u=Depends(current_user),s:Session=Depends(db)):
    event=s.get(Event,event_id)
    if not event:
        raise HTTPException(404,"Event not found")
    if event.customer_id!=u.id:
        provider=s.query(Provider).filter_by(user_id=u.id).first() if u.role in {"PROVIDER","CUSTOMER_PROVIDER"} else None
        assigned_request=provider and s.query(QuoteRequest.id).filter_by(
            event_id=event.id,
            provider_id=provider.id,
        ).first()
        customer=s.get(User,event.customer_id)
        if not assigned_request or not customer or not customer.active:
            raise HTTPException(404,"Event images not found")
    images=s.query(EventImage).filter_by(event_id=event.id).order_by(EventImage.id.asc()).all()
    return {"images":[event_image_json(image) for image in images]}

@app.put("/api/v1/customer/events/{event_id}")
def update_customer_event(
    event_id:int,
    x:CustomerEventUpdateIn,
    u=Depends(current_user),
    s:Session=Depends(db),
):
    require_customer(u)
    event=s.query(Event).filter_by(id=event_id,customer_id=u.id).first()
    if not event:
        raise HTTPException(404,"Event not found")
    if x.event_date < date.today() and x.event_date != event.event_date:
        raise HTTPException(400,"Event date cannot be changed to a past date")
    event.event_type=x.event_type.strip()
    event.city=x.city.strip()
    event.state=x.state.strip()
    event.event_date=x.event_date
    event.guests=x.guests
    event.budget=x.budget
    s.query(Requirement).filter_by(event_id=event.id).delete(synchronize_session=False)
    requested_services=list(dict.fromkeys(service.strip() for service in x.services if service.strip()))
    for service_name in requested_services:
        s.add(Requirement(event_id=event.id,service_name=service_name,details=x.details.strip()))
    for request in s.query(QuoteRequest).filter_by(event_id=event.id,customer_id=u.id).all():
        request.details=x.details.strip()
    s.commit()
    return {"id":event.id,"message":"Your event plan was updated."}

@app.post("/api/v1/quote-requests/{rid}/quote")
def submit_quote(rid:int,x:QuoteIn,u=Depends(current_user),s:Session=Depends(db)):
    if u.role not in {"PROVIDER","CUSTOMER_PROVIDER"}: raise HTTPException(403,"Provider role required")
    p=s.query(Provider).filter_by(user_id=u.id).first(); r=s.get(QuoteRequest,rid)
    if not p or not r or r.provider_id!=p.id: raise HTTPException(404,"Request not found")
    if r.status=="ACCEPTED":
        raise HTTPException(409,"This quote has already been finalized.")
    service_items=[
        {"service":item.service.strip(),"amount":item.amount}
        for item in x.service_items
    ]
    if any(not item["service"] for item in service_items):
        raise HTTPException(422,"Each quote line must include a service name")
    if service_items:
        item_total=round(sum(item["amount"] for item in service_items),2)
        if round(x.amount,2)!=item_total:
            raise HTTPException(422,"Quote total must equal the sum of service prices")
    previous_quotes=s.query(Quote).filter_by(request_id=rid).all()
    for previous in previous_quotes:
        if previous.status in {"OFFERED","SUBMITTED"}:
            previous.status="SUPERSEDED"
    q=Quote(
        request_id=rid,
        provider_id=p.id,
        amount=round(sum(item["amount"] for item in service_items),2) if service_items else x.amount,
        service_items=json.dumps(service_items,ensure_ascii=False),
        unit=x.unit,
        notes=x.notes,
        status="OFFERED",
        valid_until=x.valid_until,
    )
    r.status="QUOTED"; s.add(q); s.commit(); s.refresh(q)
    return {"id":q.id,"amount":q.amount,"status":q.status}

@app.get("/api/v1/provider/bookings")
def provider_bookings(u=Depends(current_user),s:Session=Depends(db)):
    p=s.query(Provider).filter_by(user_id=u.id).first()
    if not p: raise HTTPException(404,"Provider profile not found")
    bs=s.query(Booking).filter_by(provider_id=p.id).order_by(Booking.created_at.desc()).all()
    return [{"id":b.id,"event_id":b.event_id,"amount":b.amount,"status":b.status,"created_at":b.created_at.isoformat()} for b in bs]

@app.patch("/api/v1/provider/bookings/{bid}")
def update_booking(bid:int,status:str=Query(...),u=Depends(current_user),s:Session=Depends(db)):
    p=s.query(Provider).filter_by(user_id=u.id).first(); b=s.get(Booking,bid)
    if not p or not b or b.provider_id!=p.id: raise HTTPException(404,"Booking not found")
    allowed={"CONFIRMED","IN_PROGRESS","COMPLETED","CANCELLED"}
    if status not in allowed: raise HTTPException(400,"Invalid status")
    if b.status=="COMPLETED" and status!="COMPLETED": raise HTTPException(400,"Completed booking cannot be changed")
    b.status=status; s.commit()
    return {"id":b.id,"status":b.status}

@app.get("/api/v1/provider/availability")
def provider_availability(u=Depends(current_user),s:Session=Depends(db)):
    p=s.query(Provider).filter_by(user_id=u.id).first()
    return [{"id":a.id,"date":str(a.available_date),"available":a.available} for a in s.query(Availability).filter_by(provider_id=p.id).order_by(Availability.available_date).all()] if p else []

@app.post("/api/v1/provider/availability")
def set_availability(day:date,available:bool=True,u=Depends(current_user),s:Session=Depends(db)):
    p=s.query(Provider).filter_by(user_id=u.id).first()
    a=s.query(Availability).filter_by(provider_id=p.id,available_date=day).first()
    if not a: a=Availability(provider_id=p.id,available_date=day); s.add(a)
    a.available=available; s.commit(); return {"date":str(day),"available":available}

@app.get("/api/v1/admin/providers")
def admin_providers(u=Depends(admin),s:Session=Depends(db)):
    rows=s.query(Provider,User).join(User,Provider.user_id==User.id).order_by(
        Provider.created_at.desc()
    ).all()
    output=[]
    for provider,owner in rows:
        item=provider_json(provider)
        item.update({
            "contact_phone":provider.contact_phone or "",
            "alternate_contact_phone":provider.alternate_contact_phone or "",
            "created_at":provider.created_at.isoformat(),
            "owner":{
                "id":owner.id,
                "full_name":owner.name,
                "email":owner.email,
                "phone":owner.phone,
                "alternate_contact_phone":owner.alternate_contact_phone or "",
                "role":owner.role,
                "active":owner.active,
                "email_verified":owner.email_verified,
                "preferred_contact_method":owner.preferred_contact_method,
                "preferred_languages":json.loads(owner.preferred_languages or "[]"),
                "city":owner.city,
                "state":owner.state,
                "address_line1":owner.address_line1,
                "address_line2":owner.address_line2,
                "locality":owner.locality,
                "postal_code":owner.postal_code,
                "created_at":owner.created_at.isoformat(),
            },
        })
        output.append(item)
    return output

@app.get("/api/v1/admin/support/messages")
def admin_support_messages(u=Depends(admin),s:Session=Depends(db)):
    rows=s.query(SupportMessage).order_by(
        SupportMessage.created_at.asc(),SupportMessage.id.asc()
    ).all()
    output=[]
    for message in rows:
        item=support_message_json(message,s)
        customer=s.get(User,message.customer_id)
        provider=s.get(Provider,message.provider_id) if message.provider_id else None
        item.update({
            "customer_name":customer.name if customer else (message.guest_name or "Guest visitor"),
            "customer_phone":customer.phone if customer else "",
            "provider_name":provider.business_name if provider else "General EventHub support",
            "guest_session_hash":message.guest_session_hash,
        })
        output.append(item)
    return output

@app.post("/api/v1/admin/support/messages/{customer_id}/reply")
def admin_reply_support_message(
    customer_id:int,
    x:SupportMessageIn,
    u=Depends(admin),
    s:Session=Depends(db),
):
    customer=s.get(User,customer_id)
    if not customer or customer.role not in {"CUSTOMER","CUSTOMER_PROVIDER"}:
        raise HTTPException(404,"Customer account not found")
    if x.provider_id is not None and not s.get(Provider,x.provider_id):
        raise HTTPException(404,"Provider not found")
    message=SupportMessage(
        customer_id=customer.id,
        provider_id=x.provider_id,
        sender_id=u.id,
        message=x.message,
    )
    s.add(message)
    s.commit()
    s.refresh(message)
    return support_message_json(message,s)

@app.post("/api/v1/admin/support/guest-messages/{session_hash}/reply")
def admin_reply_guest_support_message(
    session_hash:str,
    x:SupportMessageIn,
    u=Depends(admin),
    s:Session=Depends(db),
):
    if not re.fullmatch(r"[a-f0-9]{64}",session_hash):
        raise HTTPException(404,"Guest support conversation not found")
    guest_message=s.query(SupportMessage).filter(
        SupportMessage.guest_session_hash==session_hash,
        SupportMessage.customer_id.is_(None),
    ).order_by(SupportMessage.created_at.desc(),SupportMessage.id.desc()).first()
    if not guest_message:
        raise HTTPException(404,"Guest support conversation not found")
    message=SupportMessage(
        customer_id=None,
        provider_id=None,
        sender_id=u.id,
        guest_session_hash=session_hash,
        guest_name=guest_message.guest_name or "Guest visitor",
        message=x.message,
    )
    s.add(message)
    s.commit()
    s.refresh(message)
    return support_message_json(message,s)

@app.get("/api/v1/admin/users")
def admin_users(u=Depends(admin),s:Session=Depends(db)):
    rows=s.query(User,Provider).outerjoin(Provider,Provider.user_id==User.id).filter(
        User.role.in_(("CUSTOMER","PROVIDER","CUSTOMER_PROVIDER"))
    ).order_by(User.created_at.desc()).all()
    return [{
        "id":account.id,
        "full_name":account.name,
        "email":account.email,
        "phone":account.phone,
        "alternate_contact_phone":account.alternate_contact_phone or "",
        "role":account.role,
        "active":account.active,
        "email_verified":account.email_verified,
        "preferred_contact_method":account.preferred_contact_method,
        "preferred_languages":json.loads(account.preferred_languages or "[]"),
        "city":account.city,
        "state":account.state,
        "address_line1":account.address_line1,
        "address_line2":account.address_line2,
        "locality":account.locality,
        "postal_code":account.postal_code,
        "created_at":account.created_at.isoformat(),
        "business_name":provider.business_name if provider else "",
    } for account,provider in rows]

@app.patch("/api/v1/admin/users/{user_id}/status")
def toggle_user_status(user_id:int,active:bool=Query(...),u=Depends(admin),s:Session=Depends(db)):
    account=s.get(User,user_id)
    if not account or account.role not in {"CUSTOMER","PROVIDER","CUSTOMER_PROVIDER"}:
        raise HTTPException(404,"Customer or provider account not found")
    account.active=active
    s.commit()
    return {"id":account.id,"active":account.active}

@app.patch("/api/v1/admin/providers/{pid}/verification")
def verify_provider(pid:int,status:str=Query(...),u=Depends(admin),s:Session=Depends(db)):
    if status not in {"APPROVED","REJECTED","PENDING"}: raise HTTPException(400,"Invalid verification status")
    p=s.get(Provider,pid)
    if not p: raise HTTPException(404,"Provider not found")
    p.verification_status=status; p.verified=(status=="APPROVED"); s.commit()
    return provider_json(p)

@app.get("/api/v1/admin/categories")
def categories(u=Depends(admin),s:Session=Depends(db)):
    return [{"id":c.id,"name":c.name,"description":c.description,"active":c.active} for c in s.query(Category).order_by(Category.name).all()]

@app.post("/api/v1/admin/categories")
def add_category(x:CategoryIn,u=Depends(admin),s:Session=Depends(db)):
    if s.query(Category).filter(func.lower(Category.name)==x.name.lower()).first(): raise HTTPException(409,"Category exists")
    c=Category(name=x.name,description=x.description); s.add(c); s.commit(); s.refresh(c)
    return {"id":c.id,"name":c.name,"description":c.description,"active":c.active}

@app.patch("/api/v1/admin/categories/{cid}")
def toggle_category(cid:int,active:bool=Query(...),u=Depends(admin),s:Session=Depends(db)):
    c=s.get(Category,cid)
    if not c: raise HTTPException(404,"Category not found")
    c.active=active; s.commit(); return {"id":c.id,"active":c.active}

@app.get("/api/v1/admin/services")
def admin_services(u=Depends(admin),s:Session=Depends(db)):
    return [{"id":x.id,"name":x.name,"category_id":x.category_id,"active":x.active} for x in s.query(Service).order_by(Service.name).all()]

@app.post("/api/v1/admin/services")
def add_service(x:ServiceIn,u=Depends(admin),s:Session=Depends(db)):
    if not s.get(Category,x.category_id): raise HTTPException(404,"Category not found")
    z=Service(name=x.name,category_id=x.category_id); s.add(z); s.commit(); s.refresh(z)
    return {"id":z.id,"name":z.name,"category_id":z.category_id,"active":z.active}

@app.patch("/api/v1/admin/services/{sid}")
def toggle_service(sid:int,active:bool=Query(...),u=Depends(admin),s:Session=Depends(db)):
    z=s.get(Service,sid)
    if not z: raise HTTPException(404,"Service not found")
    z.active=active; s.commit(); return {"id":z.id,"active":z.active}

@app.get("/api/v1/admin/reviews/reported")
def reported_reviews(u=Depends(admin),s:Session=Depends(db)):
    rs=s.query(Review).filter_by(reported=True).order_by(Review.created_at.desc()).all()
    return [{"id":r.id,"booking_id":r.booking_id,"provider_id":r.provider_id,"rating":r.rating,"comment":r.comment,"reason":r.report_reason,"published":r.published} for r in rs]

@app.patch("/api/v1/admin/reviews/{rid}")
def moderate_review(rid:int,action:str=Query(...),u=Depends(admin),s:Session=Depends(db)):
    r=s.get(Review,rid)
    if not r: raise HTTPException(404,"Review not found")
    if action=="publish": r.published=True; r.reported=False
    elif action=="hide": r.published=False; r.reported=False
    elif action=="dismiss_report": r.reported=False
    else: raise HTTPException(400,"Invalid action")
    if action in {"publish","hide"}:
        s.flush()
        provider=s.get(Provider,r.provider_id)
        if provider: refresh_provider_rating(s,provider)
    s.commit()
    return {"id":r.id,"published":r.published,"reported":r.reported}

@app.get("/api/v1/admin/summary")
def admin_summary(u=Depends(admin),s:Session=Depends(db)):
    return {"providers":s.query(Provider).count(),"pending_providers":s.query(Provider).filter_by(verification_status="PENDING").count(),
            "categories":s.query(Category).count(),"services":s.query(Service).count(),"reported_reviews":s.query(Review).filter_by(reported=True).count(),
            "bookings":s.query(Booking).count()}

@app.post("/api/v1/bookings/{bid}/review")
def create_review(bid:int,x:ReviewIn,u=Depends(current_user),s:Session=Depends(db)):
    b=s.get(Booking,bid)
    if not b or b.customer_id!=u.id: raise HTTPException(404,"Booking not found")
    if b.status!="COMPLETED": raise HTTPException(400,"Only completed bookings can be reviewed")
    if s.query(Review).filter_by(booking_id=bid).first(): raise HTTPException(409,"Booking already reviewed")
    review_data=x.model_dump(exclude={"images"})
    r=Review(booking_id=bid,customer_id=u.id,provider_id=b.provider_id,**review_data); s.add(r)
    p=s.get(Provider,b.provider_id)
    s.flush()
    s.add_all([
        ReviewImage(review_id=r.id,file_name=image.file_name,image_data=image.image_data)
        for image in x.images
    ])
    refresh_provider_rating(s,p)
    s.commit(); return {"id":r.id}

@app.get("/api/v1/providers/{pid}/reviews")
def provider_reviews(pid:int,s:Session=Depends(db)):
    p=s.get(Provider,pid)
    if not p or not s.query(User).filter_by(id=p.user_id,active=True).first():
        raise HTTPException(404,"Provider not found")
    rows=s.query(Review,User).join(User,Review.customer_id==User.id).filter(
        Review.provider_id==pid,Review.published.is_(True)
    ).order_by(Review.created_at.desc()).all()
    review_ids=[review.id for review,_ in rows]
    images_by_review={}
    if review_ids:
        review_images=s.query(ReviewImage).filter(
            ReviewImage.review_id.in_(review_ids)
        ).order_by(ReviewImage.id.asc()).all()
        for image in review_images:
            images_by_review.setdefault(image.review_id,[]).append({
                "id":image.id,
                "file_name":image.file_name,
                "image_data":image.image_data,
            })
    return [{
        "id":review.id,
        "rating":review.rating,
        "comment":review.comment,
        "images":images_by_review.get(review.id,[]),
        "reviewer_name":customer.name,
        "created_at":review.created_at.isoformat(),
    } for review,customer in rows]

@app.post("/api/v1/providers/{pid}/reviews")
def submit_provider_review(pid:int,x:ProviderReviewIn,u=Depends(current_user),s:Session=Depends(db)):
    if u.role not in {"CUSTOMER","CUSTOMER_PROVIDER"}:
        raise HTTPException(403,"Customer account required to leave a provider review")
    p=s.get(Provider,pid)
    if not p or not s.query(User).filter_by(id=p.user_id,active=True).first():
        raise HTTPException(404,"Provider not found")
    review=s.query(Review).filter_by(customer_id=u.id,provider_id=pid).order_by(Review.created_at.desc()).first()
    if review:
        review.rating=x.rating
        review.comment=x.comment.strip()
        review.published=True
        review.reported=False
        review.report_reason=""
        s.query(ReviewImage).filter_by(review_id=review.id).delete(
            synchronize_session=False
        )
    else:
        review=Review(
            booking_id=None,
            customer_id=u.id,
            provider_id=pid,
            rating=x.rating,
            comment=x.comment.strip(),
        )
        s.add(review)
    s.flush()
    s.add_all([
        ReviewImage(review_id=review.id,file_name=image.file_name,image_data=image.image_data)
        for image in x.images
    ])
    refresh_provider_rating(s,p)
    s.commit()
    return {"id":review.id,"rating":review.rating,"comment":review.comment}

@app.post("/api/v1/reviews/{rid}/report")
def report_review(rid:int,x:ReportIn,u=Depends(current_user),s:Session=Depends(db)):
    r=s.get(Review,rid)
    if not r: raise HTTPException(404,"Review not found")
    r.reported=True; r.report_reason=x.reason; s.commit(); return {"reported":True}
