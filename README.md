LoadBlast
Overview

LoadBlast is a browser-based load testing platform that enables developers to benchmark API performance under configurable traffic conditions. Users can define a target endpoint, concurrency level, ramp-up duration, and test duration, while monitoring real-time throughput, latency percentiles (p50, p90, p99), and error rates through a live dashboard.

The platform uses a FastAPI backend with an asynchronous request engine powered by asyncio and streams live metrics to a Next.js frontend via WebSockets.

Tech Stack

Backend: FastAPI, Python, asyncio, WebSockets, Pydantic

Frontend: Next.js, TypeScript, React, Recharts

Infrastructure: Render, Vercel

Key Features
Configurable load testing with adjustable concurrency and duration
Real-time metrics streaming using WebSockets
Live visualization of Requests Per Second (RPS), latency percentiles, and error rates
Graceful test cancellation and status tracking
SSRF protection and target validation
Async request execution using semaphore-based concurrency control
Architecture
Next.js Dashboard
       │
       │ REST API
       ▼
FastAPI Backend
       │
       │ WebSocket Metrics Stream
       ▼
Asyncio Load Generator
       │
       ▼
Target HTTP Endpoint
Design Decisions

LoadBlast uses a single-process architecture where the load generator runs inside the FastAPI application rather than distributing work across multiple worker processes.

This approach was chosen to:

Reduce operational complexity
Focus on concurrency fundamentals
Deliver an end-to-end MVP within five days
Demonstrate asyncio-based high-concurrency programming

Concurrency is controlled through asyncio.Semaphore, preventing resource exhaustion while allowing hundreds of concurrent requests.

Technical Challenges
Accurate Percentile Calculations

Implemented a custom metrics aggregation system that computes p50, p90, and p99 latency values using the nearest-rank percentile algorithm to provide statistically accurate performance insights.

Real-Time Metric Streaming

Designed a WebSocket-based event pipeline that pushes live performance metrics to connected clients every 500ms without blocking ongoing load generation.

Concurrent Request Management

Built an asyncio-based request engine supporting:

Configurable concurrency limits
Linear ramp-up strategies
Graceful cancellation
Resource-safe execution
Scalability Considerations

Current implementation supports hundreds of concurrent virtual users from a single FastAPI instance.

For production-scale load generation, the architecture could evolve to:

Distributed worker nodes
Redis-based task coordination
Horizontal scaling across multiple generators
Persistent storage for historical test results
Multi-region load execution
Results
Supports 500+ concurrent requests
Streams live performance metrics with sub-second updates
Computes real-time latency percentiles (p50/p90/p99)
Provides automated API performance benchmarking through a browser-based interface
What I Learned
Asynchronous programming with asyncio
WebSocket-based real-time systems
Performance testing fundamentals
Concurrency management and backpressure handling
Full-stack system design using FastAPI and Next.js
