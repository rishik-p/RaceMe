const express = require("express");
const http = require("http");
const { Server } = require("socket.io");
const cors = require("cors");

const app = express();
app.use(cors());

const server = http.createServer(app);

const rooms = {};

const commonWords = [
  "the", "be", "to", "of", "and", "a", "in", "that", "have", "I",
  "it", "for", "not", "on", "with", "he", "as", "you", "do", "at",
  "this", "but", "his", "by", "from", "they", "we", "say", "her",
  "she", "or", "an", "will", "my", "one", "all", "would", "there",
  "their", "is", "are", "was", "were", "been", "has", "had", "did"
];

const generateParagraph = (wordCount = 40) => {
  let result = [];

  for (let i = 0; i < wordCount; i++) {
    const word = commonWords[Math.floor(Math.random() * commonWords.length)];
    result.push(word);
  }
  console.log("generated:", result);

  return result.join(" ");
  
};

// Socket.IO setup
//This creates a Socket.IO server and attaches it to your HTTP server.
const io = new Server(server, {
  cors: {
    origin: "*", // later restrict this
  },
});

// When a user connects
io.on("connection", (socket) => {
  console.log("User connected:", socket.id);

  socket.on("createRoom", (playerName) => {
  const roomCode = generateRoomCode();

  rooms[roomCode] = {
  players: [{ id: socket.id, name: playerName }], // ✅ FIX
  host: socket.id,
  gameStarted: false,
  results: []
};

  socket.join(roomCode);
  console.log(`Room created: ${roomCode} by ${playerName}`);
  socket.emit("roomCreated", {
    roomCode,
    players: rooms[roomCode].players,
    isHost: true
  });
});

socket.on("joinRoom", ({ roomCode, playerName }) => {
  const room = rooms[roomCode];
  if (!room) {
    return socket.emit("errorMessage", "Room not found");
  }
  const exists = room.players.find(p => p.id === socket.id);
  if (exists) return;
  console.log(`${playerName} joined room: ${roomCode}`);
  console.log("Current players:", room.players);
  console.log("line 59");
  room.players.push({ id: socket.id, name: playerName });
  socket.join(roomCode);
  io.to(roomCode).emit("playerJoined", room.players);
  socket.emit("isHost", false);
});

  // Listen to custom event
  socket.on("test", (data) => {
    console.log("Received from client:", data);

    // Send back response
    socket.emit("testResponse", "Hello from server!");
  });

  // When user disconnects
  socket.on("disconnect", () => {
  for (const roomCode in rooms) {
    const room = rooms[roomCode];

    room.players = room.players.filter(p => p.id !== socket.id);

    // Update remaining players
    io.to(roomCode).emit("playerJoined", room.players);

    // Delete empty room
    if (room.players.length === 0) {
      delete rooms[roomCode];
      console.log(`Room deleted: ${roomCode}`);
    }
  }
});

socket.on("startGame", (roomCode) => {
  const room = rooms[roomCode];

  if (!room) return;

  // Only host can start
  if (socket.id !== room.host) return;

  room.gameStarted = true;

const text = generateParagraph(50); // 50 words
  // passages[Math.floor(Math.random() * passages.length)]

  // Countdown sync
  let countdown = 3;

  const interval = setInterval(() => {
    io.to(roomCode).emit("countdown", countdown);
    countdown--;

    if (countdown < 0) {
      clearInterval(interval);

      // Send start signal with text
      io.to(roomCode).emit("gameStart", {
        text,
        startTime: Date.now()
      });
    }
  }, 1000);
});

socket.on("progressUpdate", ({ roomCode, progress }) => {
  // send progress to everyone in room
  io.to(roomCode).emit("playerProgress", {
    playerId: socket.id,
    progress
  });
});

socket.on("playerFinished", ({ roomCode, wpm, accuracy, time }) => {
  const room = rooms[roomCode];
  if (!room) return;

  const player = room.players.find(p => p.id === socket.id);

  room.results.push({
    id: socket.id,
    name: player.name,
    wpm,
    accuracy,
    time
  });

  // If all players finished
  if (room.results.length === room.players.length) {

    // Sort by WPM (descending)
    room.results.sort((a, b) => b.wpm - a.wpm);

    io.to(roomCode).emit("gameResults", room.results);
  }
});

socket.on("rematch", (roomCode) => {
  const room = rooms[roomCode];
  if (!room) return;

  // Only host can trigger rematch
  if (socket.id !== room.host) return;

  // ✅ Reset game state
  room.results = [];
  room.gameStarted = false;

  // ✅ NEW: Reset progress (optional but good)
  // (frontend will handle it, but this keeps backend clean)

  // ✅ NEW: Generate fresh text
  const text = generateParagraph(50);

  // ✅ NEW: Notify clients to reset UI BEFORE countdown
  io.to(roomCode).emit("resetGame");

  let countdown = 3;

  const interval = setInterval(() => {
    io.to(roomCode).emit("countdown", countdown);
    countdown--;

    if (countdown < 0) {
      clearInterval(interval);

      room.gameStarted = true; // ✅ important

      io.to(roomCode).emit("gameStart", {
        text,
        startTime: Date.now()
      });
    }
  }, 1000);
});

});

const generateRoomCode = () => {
  const characters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += characters.charAt(Math.floor(Math.random() * characters.length));
  }
  return code;
};


server.listen(4000, () => {
  console.log("Server running on port 4000");
});