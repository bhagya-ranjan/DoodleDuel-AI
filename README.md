# 🎨 DoodleDuel

> A modern real-time multiplayer drawing and guessing game with an AI-powered opponent built using React, Socket.IO and Google's Gemini API.

![Home](./screenshots/home.png)

---

## ✨ Features

- 🎮 Real-time multiplayer gameplay
- 🤖 AI player powered by Google Gemini
- 🎨 Smooth collaborative drawing canvas
- 💬 Live chat and guessing
- 🏆 Real-time leaderboard
- ⏱️ Multiple rounds with configurable timer
- 🎯 Word selection for the drawer
- 🌙 Modern dark-themed UI
- 📱 Responsive design
- ⚡ Low latency communication using Socket.IO

---

## 📸 Screenshots

### 🏠 Home Screen

![Home](./screenshots/home.png)

---

### 👥 Lobby

![Lobby](./screenshots/lobby.png)

---

### 🎨 Gameplay

![Gameplay](./screenshots/gamepage.png)

---


---

### 📝 Word Selection

![Word Selection](./screenshots/selectword.png)

---


---

## 🚀 Tech Stack

### Frontend

- React
- Vite
- Tailwind CSS v4
- Socket.IO Client

### Backend

- Node.js
- Express.js
- Socket.IO

### AI

- Google Gemini 2.5 Flash API

---

## 📂 Project Structure

```
doodleduel/
│
├── client/
│   ├── src/
│   └── ...
│
├── server/
│   ├── index.js
│   ├── room.js
│   ├── aiPlayer.js
│   └── ...
│
├── screenshots/
│
├── README.md
└── .gitignore
```

---

## ⚙️ Installation

### Clone

```bash
git clone https://github.com/YOUR_USERNAME/DoodleDuel.git

cd DoodleDuel
```

---

### Backend

```bash
cd server

npm install
```

Create a `.env`

```env
GEMINI_API_KEY=YOUR_API_KEY
```

Run

```bash
npm run dev
```

---

### Frontend

```bash
cd client

npm install

npm run dev
```

---

## 🎮 Gameplay

1. Create a room
2. Share the room code
3. Friends join the room
4. Host starts the game
5. Drawer selects one of three words
6. Draw using the canvas
7. Other players (and optionally the AI) guess the word
8. Points are awarded based on correct guesses
9. Highest score after all rounds wins

---

## 🤖 AI Player

The game includes an optional AI opponent powered by **Google Gemini**.

The AI:

- Watches the live canvas
- Periodically analyzes the drawing
- Makes guesses like a real player
- Scores points normally
- Can be enabled or disabled by the host

---

## 🌟 Highlights

- Multiplayer synchronization using Socket.IO
- AI vision-based guessing with Gemini
- Responsive dark UI
- Real-time drawing synchronization
- Canvas snapshot generation
- Dynamic score calculation
- Smooth game state transitions

---

## 📈 Future Improvements

- Voice chat
- Friends system
- Player profiles
- Match history
- Drawing replay
- Spectator mode
- Custom rooms
- Mobile optimization

---

## 👨‍💻 Author

**Bhagya Ranjan Singh**

- GitHub: https://github.com/YOUR_USERNAME
- LinkedIn: https://linkedin.com/in/YOUR_LINKEDIN

---

## ⭐ If you like this project

Please consider giving it a ⭐ on GitHub!