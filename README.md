# SecureChat

A real-time, secure chat application featuring built-in video calling, screen sharing, and an interactive whiteboard. 

This project is built using modern web development technologies to ensure high performance, responsiveness, and security.

## 🚀 Features

* **Real-time Messaging:** Chat instantly with peers without delays.
* **Video Calling:** Communicate face-to-face with built-in video functionality.
* **Screen Sharing:** Share your screen with others easily.
* **Interactive Whiteboard:** Collaborate visually in real time.
* **Secure Connections:** Incorporates cryptographic elements to keep communications safe.

## 🛠 Tech Stack

* **Frontend:** React, Vite, Tailwind CSS, Lucide React
* **Backend:** Node.js, Express
* **Real-time Communication:** Socket.IO
* **Cryptography:** Crypto-JS

## ⚙️ Prerequisites

You will need **Node.js** (v16 or higher) and **npm** installed on your system.

## 🏃‍♂️ How to Run the App Locally

This project is split into two parts: the backend server and the frontend client. You will need to run both simultaneously.

### 1. Start the Backend Server

Open a terminal and navigate to the backend folder:

```bash
cd backend
npm install
node server.js
```
*The backend server will run on `http://localhost:5000` (or whichever port is defined).*

### 2. Start the Frontend Client

Open a new terminal and navigate to the frontend folder:

```bash
cd frontend
npm install
npm run dev
```
*The frontend client will generally be accessible at `http://localhost:5173`.*

## 📋 Note on Dependencies

This is a JavaScript/Node.js application, which means that dependencies are managed via the `package.json` files in the respective `frontend` and `backend` folders, utilizing `npm install` rather than a Python `requirements.txt`.
