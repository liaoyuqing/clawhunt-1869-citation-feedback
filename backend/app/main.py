"""FastAPI application for the assistant citation panel and feedback endpoint.

Two routers: citations (read) and feedback (write). The citation stub and the
review-queue / audit stubs stand in for S3-KB and S5-GW; README lists every
integration point and what the real module has to provide.
"""
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .api import citations, feedback

app = FastAPI(title="Assistant citation and feedback API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)

app.include_router(citations.router)
app.include_router(feedback.router)


@app.get("/healthz")
def healthz() -> dict:
    return {"ok": True}
