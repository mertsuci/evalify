# Evalify

**A web platform for running human-subject studies that compare software artifacts**: source code, test cases, UML diagrams and requirements documents.

> Course team project for **CS 319 – Object-Oriented Software Engineering** at Bilkent University (Fall 2025).

| Sign in | Researcher dashboard |
|---|---|
| ![Sign-in page](docs/screenshots/login.png) | ![Researcher dashboard](docs/screenshots/researcher.png) |

## What it does

- **Studies:** researchers create studies, upload artifacts (one by one or in bulk) and define weighted evaluation criteria.
- **Competency checks:** participants take quizzes, written by hand or generated with AI, before tasks are assigned.
- **Comparison view:** artifacts are shown side by side with synchronized scrolling, highlighting and annotations.
- **Roles:** admin, researcher, participant, reviewer and project manager, each with its own dashboard.
- **Results:** progress tracking, charts and CSV / PDF / JSON export.

## Stack

Next.js 14 · React 18 · TypeScript · Flask · Flask-SocketIO · PostgreSQL 15 · Google Gemini · Docker Compose

## Run it

You need Docker.

```bash
cp .env.example .env
docker compose up --build
```

Then open <http://localhost:3000> and create an account. E-mail and AI features need the optional keys described in `.env.example`.

## My part (Mert Suci)

From the commit history:

- AI features: Gemini integration, AI artifact generation and quiz creation / grading
- Study creation and the data operations behind it
- Quiz pages, reviewer functions and study results with export
- Bug fixes across the backend and researcher pages

## Team

| Name | GitHub |
|---|---|
| Ahmet Büyükberber | [AhmetBUYUKBERBER](https://github.com/AhmetBUYUKBERBER) |
| Atakan Kaya | [Atakan-Kaya35](https://github.com/Atakan-Kaya35) |
| Burkay Tunçtürk | [Bruhkay](https://github.com/Bruhkay) |
| Melike Kara | [melik3kara](https://github.com/melik3kara) |
| Mert Suci | [mertsuci](https://github.com/mertsuci) |

## Known limitations

This is a course prototype. Authentication is simplified and the server is a development server, so do not deploy it with real data.

Project reports, user and developer manuals are in [`Deliverable/`](Deliverable/).
