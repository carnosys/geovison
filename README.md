# GeoVision – AI-Powered Land-Use Planning System

GeoVision is a full-stack geospatial AI system designed to assist urban planners in evaluating land-use suitability, zoning compliance, and spatial planning alternatives.

It combines machine learning, retrieval-augmented generation (RAG), and GIS processing within a structured multi-agent architecture.

---

## 🚀 Overview

GeoVision transforms parcel-level data into actionable planning insights through:

- Environmental suitability prediction  
- Zoning regulation analysis with citations  
- Spatial geometry generation  
- Multi-stage workflow orchestration  

The system is built using a job-based asynchronous architecture to simulate real-world AI planning workflows.

---

## 🏗 Architecture

GeoVision consists of four main AI components coordinated by an Orchestrator:

### 1️⃣ Environment Agent
- Uses XGBoost model
- Predicts land-use suitability (residential, commercial, industrial, green)
- Based on environmental risk scores

### 2️⃣ Zoning Agent
- RAG-based chatbot
- Uses vector embeddings for zoning documents
- Returns regulation answers with citations

### 3️⃣ Spatial Agent
- Generates geometries (subdivisions, buffers, grids, etc.)
- Produces alternative planning layouts

### 4️⃣ Orchestrator
- Manages full planning workflow lifecycle
- Runs agents in structured stages
- Tracks job progress and status
- Returns unified planning results

### Workflow

Frontend → Orchestrator → Environment → Zoning → Merge → Spatial → Result

---

## 🖥 Tech Stack

### Frontend
- React
- TypeScript
- Leaflet (interactive maps)

### Backend
- FastAPI
- XGBoost (ML prediction)
- ChromaDB (vector database)
- OpenAI GPT-4o-mini (LLM reasoning)
- GeoPandas + Shapely (GIS processing)

---

## 📦 Key Features

- Parcel-level environmental suitability scoring  
- Zoning regulation Q&A with citations  
- Spatial data generation and visualization  
- Asynchronous job-based execution  
- Real-time progress tracking (0–100%)  
- Modular multi-agent design  

