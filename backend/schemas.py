from datetime import datetime
from pydantic import BaseModel, Field


class ChunkOut(BaseModel):
    company: str
    file: str
    page: int
    text: str
    score: float


class AskRequest(BaseModel):
    question: str = Field(..., min_length=1, max_length=1000)
    company: str | None = None


class AskResponse(BaseModel):
    id: int | None = None
    answer: str
    chunks: list[ChunkOut]
    latency_ms: int


class CompareRequest(BaseModel):
    question: str = Field(..., min_length=1, max_length=1000)
    companies: list[str] = Field(..., min_length=2, max_length=4)


class CompareItem(BaseModel):
    company: str
    answer: str
    chunks: list[ChunkOut]


class CompareResponse(BaseModel):
    question: str
    results: list[CompareItem]
    latency_ms: int


class PolicyOut(BaseModel):
    id: int
    company: str
    display_name: str
    policy_name: str
    file_name: str
    source: str
    chunk_count: int
    created_at: datetime

    model_config = {"from_attributes": True}


class CompanyOption(BaseModel):
    company: str
    display_name: str
    policy_count: int


class PoliciesResponse(BaseModel):
    policies: list[PolicyOut]
    companies: list[CompanyOption]


class UploadResponse(BaseModel):
    policy: PolicyOut
    message: str


class HistoryItem(BaseModel):
    id: int
    mode: str
    question: str
    company_filter: str | None
    answer_text: str
    chunks_json: list[ChunkOut]
    latency_ms: int
    created_at: datetime

    model_config = {"from_attributes": True}
