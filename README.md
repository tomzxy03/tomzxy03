<div align="center">

<img src="./assets/header.svg" alt="Hi, I’m Tomzxy — Backend & AI/RAG developer" width="100%" />

<a href="https://github.com/tomzxy03/fbu_chat_rag"><img alt="Featured project" src="https://img.shields.io/badge/Featured-FBU%20Chat-58a6ff?style=for-the-badge&logo=github&logoColor=white" /></a>
<a href="https://chat.bustomzxy.org"><img alt="Live demo" src="https://img.shields.io/badge/Live%20demo-online-3fb950?style=for-the-badge&logo=docker&logoColor=white" /></a>
<a href="https://github.com/tomzxy03?tab=followers"><img alt="Followers" src="https://img.shields.io/github/followers/tomzxy03?style=for-the-badge&logo=github&label=Followers&color=8250df" /></a>

</div>

<br />

<table>
<tr>
<td width="52%" valign="middle">

<img src="./assets/terminal.gif" alt="Animated terminal intro" width="100%" />

</td>
<td valign="middle">

### 👨‍💻 About me

I’m a software developer building practical backend systems and AI-powered applications.

I like seeing how the pieces fit together — from **database design** and **API development** to **information retrieval**, **system architecture** and **deployment**.

**Currently exploring:** RAG pipelines · hybrid search · distributed systems

</td>
</tr>
</table>

<div align="center"><img src="./assets/divider.svg" width="60%" alt="" /></div>

## 📊 Live metrics

<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/stats-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./assets/stats-light.svg">
  <img alt="GitHub stats" src="./assets/stats-dark.svg" width="49%" />
</picture>
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/languages-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./assets/languages-light.svg">
  <img alt="Top languages" src="./assets/languages-dark.svg" width="49%" />
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./assets/contributions-dark.svg">
  <source media="(prefers-color-scheme: light)" srcset="./assets/contributions-light.svg">
  <img alt="Contribution activity" src="./assets/contributions-dark.svg" width="100%" />
</picture>

<!--UPDATED:START-->
<sub>Auto-updated 2026-12-19 (UTC) by GitHub Actions</sub>
<!--UPDATED:END-->

</div>

<div align="center"><img src="./assets/divider.svg" width="60%" alt="" /></div>

## 🚀 Featured project

### FBU Chat — AI University Assistant

An AI assistant that helps students and faculty search university documents and academic information using **Retrieval-Augmented Generation (RAG)**.

- Hybrid search combining vector search and full-text search
- Document processing and ingestion pipeline
- Backend services with Spring Boot and FastAPI
- PostgreSQL + pgvector
- React frontend and Docker-based deployment

🔗 [Repository](https://github.com/tomzxy03/fbu_chat_rag) · [Live demo](https://chat.bustomzxy.org)

<details>
<summary><b>Architecture overview</b> (simplified — edit to match the real design)</summary>

```mermaid
flowchart LR
    U([User]) --> FE[React + Vite]
    FE --> API[Spring Boot API]
    API --> RAG[FastAPI RAG service]
    RAG --> VEC[(PostgreSQL<br/>pgvector)]
    RAG --> FTS[(PostgreSQL<br/>full-text search)]
    RAG --> LLM{{LLM}}
    ING[Ingestion pipeline] --> VEC
    ING --> FTS
```

</details>

## 🔭 Recently active

<!--RECENT:START-->
| Repository | About | Language | ★ | Last push |
| --- | --- | --- | ---: | --- |
| [**fbu_chat_rag**](https://github.com/tomzxy03/fbu_chat_rag) | AI-powered university assistant built with RAG to help students and faculty search university regulations, announcements, academic information, and documents using natural language. | Java | 0 | 2026-08-17 |
| [**bussystem**](https://github.com/tomzxy03/bussystem) | — | Java | 0 | 2026-05-03 |
| [**webquiz**](https://github.com/tomzxy03/webquiz) | A web quiz make using Java, contribute management, examine quiz, create class for groups | Java | 0 | 2026-04-06 |
| [**nixos-dotfiles**](https://github.com/tomzxy03/nixos-dotfiles) | — | Python | 0 | 2025-06-20 |
<!--RECENT:END-->

<div align="center"><img src="./assets/divider.svg" width="60%" alt="" /></div>

## 🧰 Tech stack

<div align="center">

<img src="https://skillicons.dev/icons?i=java,py,cpp,js,spring,fastapi,postgres,react,vite,docker,linux,nginx&perline=12" alt="Tech stack icons" />

</div>

| | |
| --- | --- |
| **Languages** | Java, Python, C++, JavaScript |
| **Backend** | Spring Boot, FastAPI, REST APIs |
| **Database** | PostgreSQL, pgvector |
| **AI** | RAG, embeddings, hybrid search, LLM integration |
| **Frontend** | React, Vite |
| **Infrastructure** | Docker, Linux, Nginx |

<!--
## 📬 Connect  (uncomment and fill in)
[![Email](https://img.shields.io/badge/Email-you%40example.com-ea4335?style=for-the-badge&logo=gmail&logoColor=white)](mailto:you@example.com)
[![LinkedIn](https://img.shields.io/badge/LinkedIn-your--handle-0a66c2?style=for-the-badge&logo=linkedin&logoColor=white)](https://linkedin.com/in/your-handle)
-->

<br />

<div align="center">

> *I learn by building, experimenting, and understanding how systems work under the hood.*

<img src="./assets/footer.svg" alt="Thanks for stopping by" width="100%" />

</div>
