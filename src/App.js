import React, { useEffect, useState } from "react";
import { io } from "socket.io-client";

const socket = io("http://localhost:4000");

function App() {
  const [gamePhase, setGamePhase] = useState("lobby");

  const [timeLeft, setTimeLeft] = useState(30);
  const [finished, setFinished] = useState(false);
  const [name, setName] = useState("");
  const [roomCode, setRoomCode] = useState("");
  const [players, setPlayers] = useState([]);
  const [isHost, setIsHost] = useState(false);

  const [gameStarted, setGameStarted] = useState(false);
  const [countdown, setCountdown] = useState("");
  const [text, setText] = useState("");

  const [typed, setTyped] = useState("");
  const [startTime, setStartTime] = useState(0);
  const [accuracy, setAccuracy] = useState(0);
  const [wpm, setWpm] = useState(0);

  const [results, setResults] = useState([]);
  const [progressMap, setProgressMap] = useState({});

  // SOCKET EVENTS
  useEffect(() => {
    socket.on("connect", () => {
      console.log("Connected:", socket.id);
    });

    socket.on("resetGame", () => {
      setGamePhase("lobby");
      setGameStarted(false);
      setTyped("");
      setAccuracy(0);
      setWpm(0);
      setResults([]);
      setProgressMap({});
      setTimeLeft(30);
      setFinished(false);
    });

    socket.on("roomCreated", (data) => {
      setRoomCode(data.roomCode);
      setPlayers(data.players);
      setIsHost(true);
    });

    socket.on("playerJoined", (playersList) => {
      setPlayers(playersList);
    });

    socket.on("isHost", (val) => setIsHost(val));

    socket.on("countdown", (num) => {
      setCountdown(num >= 0 ? num : "GO!");
    });

    socket.on("gameStart", (data) => {
      setCountdown("");
      setText(data.text);
      setGameStarted(true);
      setGamePhase("playing");

      setTyped("");
      setAccuracy(0);
      setWpm(0);
      setResults([]);
      setProgressMap({});
      setStartTime(Date.now());
      setTimeLeft(30);
      setFinished(false);
    });

    socket.on("playerProgress", (data) => {
      setProgressMap((prev) => ({
        ...prev,
        [data.playerId]: data.progress,
      }));
    });

    socket.on("gameResults", (res) => {
      setResults(res);
      setGamePhase("results");
    });

    return () => {
      socket.off("connect");
      socket.off("resetGame");
      socket.off("roomCreated");
      socket.off("playerJoined");
      socket.off("isHost");
      socket.off("countdown");
      socket.off("gameStart");
      socket.off("playerProgress");
      socket.off("gameResults");
    };
  }, []);

  // KEYBOARD
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (!gameStarted) return;

      if (e.key === "Backspace") {
        setTyped((prev) => prev.slice(0, -1));
        return;
      }

      if (e.key.length === 1) {
        setTyped((prev) => prev + e.key);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [gameStarted]);

  // CALCULATIONS
  useEffect(() => {
    if (!typed || !startTime || !text) return;

    let correct = 0;
    for (let i = 0; i < typed.length; i++) {
      if (typed[i] === text[i]) correct++;
    }

    const acc = (correct / typed.length) * 100 || 0;
    setAccuracy(acc);

    const progress = Math.min((typed.length / text.length) * 100, 100);
    socket.emit("progressUpdate", { roomCode, progress });

    const timeElapsed = (Date.now() - startTime) / 1000;

    if (timeElapsed > 0) {
      const liveWpm = (typed.length / 5) / (timeElapsed / 60);
      setWpm(liveWpm.toFixed(2));
    }

    if (typed === text && !finished) {
      setFinished(true);

      const finalWpm = (typed.length / 5) / (timeElapsed / 60);

      socket.emit("playerFinished", {
        roomCode,
        wpm: finalWpm.toFixed(2),
        accuracy: acc.toFixed(2),
        time: timeElapsed.toFixed(2),
      });
    }
  }, [typed, text, startTime, roomCode, finished]);

  // TIMER
  useEffect(() => {
    if (!gameStarted || finished) return;

    if (timeLeft <= 0) {
      setFinished(true);

      const timeTaken = 30;
      const calculatedWpm =
        (typed.length / 5) / (timeTaken / 60);

      socket.emit("playerFinished", {
        roomCode,
        wpm: calculatedWpm.toFixed(2),
        accuracy: accuracy.toFixed(2),
        time: timeTaken,
      });

      return;
    }

    const timer = setInterval(() => {
      setTimeLeft((prev) => prev - 1);
    }, 1000);

    return () => clearInterval(timer);
  }, [gameStarted, timeLeft, finished]);

  // ACTIONS
  const createRoom = () => socket.emit("createRoom", name);

  const joinRoom = () => {
    if (!name || !roomCode) return alert("Enter details");
    socket.emit("joinRoom", { roomCode, playerName: name });
  };

  const startGame = () => {
    if (players.length < 1) return alert("Need players");
    socket.emit("startGame", roomCode);
  };

  const rematch = () => socket.emit("rematch", roomCode);

  return (
    <div style={{ fontFamily: "sans-serif" }}>
      {gamePhase === "lobby" && (
        <div style={styles.center}>
          <div style={styles.card}>
            <h1>🏁 Typing Race</h1>

            <input
              placeholder="Enter name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              style={styles.input}
            />

            <button onClick={createRoom} style={styles.button}>
              Create Room
            </button>

            <input
              placeholder="Room Code"
              value={roomCode}
              onChange={(e) => setRoomCode(e.target.value)}
              style={styles.input}
            />

            <button onClick={joinRoom} style={styles.button}>
              Join Room
            </button>

            {roomCode && <h3>Room: {roomCode}</h3>}

            {players.map((p) => (
              <p key={p.id}>{p.name}</p>
            ))}

            {isHost && (
              <button onClick={startGame} style={styles.startBtn}>
                Start Game
              </button>
            )}

            <h2>{countdown}</h2>
          </div>
        </div>
      )}

      {gamePhase === "playing" && (
        <div style={styles.gameContainer}>
          <div style={styles.topBar}>
            <h2 style={{ color: timeLeft <= 5 ? "red" : "white" }}>
              ⏱ {timeLeft}s
            </h2>
            <p>WPM: {wpm}</p>
            <p>Accuracy: {accuracy.toFixed(2)}%</p>
          </div>

          <div style={styles.main}>
            <div style={styles.textBox}>
              {text &&
                text.split("").map((char, i) => {
                  let color = "#aaa";
                  if (i < typed.length) {
                    color =
                      char === typed[i] ? "#00ff9c" : "#ff4d4d";
                  }
                  return <span key={i} style={{ color }}>{char}</span>;
                })}
            </div>

            <div style={styles.playersBox}>
              {players.map((p) => (
                <div key={p.id}>
                  <p>{p.name}</p>
                  <div style={styles.progressBg}>
                    <div
                      style={{
                        width: `${progressMap[p.id] || 0}%`,
                        ...styles.progressBar,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {gamePhase === "results" && (
        <div style={styles.center}>
          <div style={styles.card}>
            <h1>🏆 Leaderboard</h1>

            {results.map((r, i) => (
              <div key={i} style={styles.resultRow}>
                <span>{i + 1}. {r.name}</span>
                <span>{r.wpm} WPM</span>
                <span>{r.accuracy}%</span>
              </div>
            ))}

            <button onClick={rematch} style={styles.startBtn}>
              Rematch
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;

const styles = {
  center: {
    display: "flex",
    justifyContent: "center",
    alignItems: "center",
    height: "100vh",
    background: "#0f0f0f",
    color: "#fff",
  },
  card: {
    background: "#1e1e1e",
    padding: "30px",
    borderRadius: "12px",
    textAlign: "center",
    width: "400px",
  },
  input: {
    width: "100%",
    padding: "10px",
    margin: "10px 0",
    borderRadius: "6px",
    border: "none",
  },
  button: {
    padding: "10px",
    width: "100%",
    marginBottom: "10px",
  },
  startBtn: {
    padding: "12px",
    width: "100%",
    background: "#00c853",
    color: "white",
    border: "none",
    marginTop: "10px",
    fontWeight: "bold",
  },
  gameContainer: {
    padding: "20px",
    background: "#0f0f0f",
    color: "#fff",
    height: "100vh",
  },
  topBar: {
    display: "flex",
    justifyContent: "space-around",
    marginBottom: "30px",
  },
  main: {
    display: "flex",
    justifyContent: "space-between",
  },
  textBox: {
    width: "65%",
    fontSize: "24px",
    lineHeight: "1.8",
    background: "#1e1e1e",
    padding: "20px",
    borderRadius: "10px",
  },
  playersBox: {
    width: "30%",
  },
  progressBg: {
    background: "#333",
    height: "20px",
    borderRadius: "10px",
  },
  progressBar: {
    height: "100%",
    background: "#00ff9c",
    borderRadius: "10px",
    transition: "width 0.2s linear",
  },
  resultRow: {
    display: "flex",
    justifyContent: "space-between",
    margin: "12px 0",
  },
};


// import React, { useEffect, useState } from "react";
// import { io } from "socket.io-client";

// const socket = io("http://localhost:4000");

// function App() {
//   const [gamePhase, setGamePhase] = useState("lobby");

//   const [timeLeft, setTimeLeft] = useState(30);
//   const [finished, setFinished] = useState(false);
//   const [name, setName] = useState("");
//   const [roomCode, setRoomCode] = useState("");
//   const [players, setPlayers] = useState([]);
//   const [isHost, setIsHost] = useState(false);

//   const [gameStarted, setGameStarted] = useState(false);
//   const [countdown, setCountdown] = useState("");
//   const [text, setText] = useState("");

//   const [typed, setTyped] = useState("");
//   const [startTime, setStartTime] = useState(0);
//   const [accuracy, setAccuracy] = useState(0);
//   const [wpm, setWpm] = useState(0);

//   const [results, setResults] = useState([]);
//   const [progressMap, setProgressMap] = useState({});

//   // SOCKET EVENTS
//   useEffect(() => {
//     socket.on("connect", () => {
//       console.log("Connected:", socket.id);
//     });

//     socket.on("resetGame", () => {
//       setGamePhase("lobby");
//       setGameStarted(false);
//       setTyped("");
//       setAccuracy(0);
//       setWpm(0);
//       setResults([]);
//       setProgressMap({});
//       setTimeLeft(30);
//       setFinished(false);
//     });

//     socket.on("roomCreated", (data) => {
//       setRoomCode(data.roomCode);
//       setPlayers(data.players);
//       setIsHost(true);
//     });

//     socket.on("playerJoined", (playersList) => {
//       setPlayers(playersList);
//     });

//     socket.on("isHost", (val) => setIsHost(val));

//     socket.on("countdown", (num) => {
//       setCountdown(num >= 0 ? num : "GO!");
//     });

//     socket.on("gameStart", (data) => {
//       setCountdown("");
//       setText(data.text);
//       setGameStarted(true);
//       setGamePhase("playing");

//       setTyped("");
//       setAccuracy(0);
//       setWpm(0);
//       setResults([]);
//       setProgressMap({});
//       setStartTime(Date.now());
//       setTimeLeft(30);
//       setFinished(false);
//     });

//     socket.on("playerProgress", (data) => {
//       setProgressMap((prev) => ({
//         ...prev,
//         [data.playerId]: data.progress,
//       }));
//     });

//     socket.on("gameResults", (res) => {
//       setResults(res);
//       setGamePhase("results");
//     });

//     return () => {
//       socket.off("connect");
//       socket.off("resetGame");
//       socket.off("roomCreated");
//       socket.off("playerJoined");
//       socket.off("isHost");
//       socket.off("countdown");
//       socket.off("gameStart");
//       socket.off("playerProgress");
//       socket.off("gameResults");
//     };
//   }, []);

//   // KEYBOARD
//   useEffect(() => {
//     const handleKeyDown = (e) => {
//       if (!gameStarted) return;

//       if (e.key === "Backspace") {
//         setTyped((prev) => prev.slice(0, -1));
//         return;
//       }

//       if (e.key.length === 1) {
//         setTyped((prev) => prev + e.key);
//       }
//     };

//     window.addEventListener("keydown", handleKeyDown);
//     return () => window.removeEventListener("keydown", handleKeyDown);
//   }, [gameStarted]);

//   // CALCULATIONS
//   useEffect(() => {
//     if (!typed || !startTime || !text) return;

//     let correct = 0;
//     for (let i = 0; i < typed.length; i++) {
//       if (typed[i] === text[i]) correct++;
//     }

//     const acc = (correct / typed.length) * 100 || 0;
//     setAccuracy(acc);

//     const progress = Math.min((typed.length / text.length) * 100, 100);
//     socket.emit("progressUpdate", { roomCode, progress });

//     const timeElapsed = (Date.now() - startTime) / 1000;

//     if (timeElapsed > 0) {
//       const liveWpm = (typed.length / 5) / (timeElapsed / 60);
//       setWpm(liveWpm.toFixed(2));
//     }

//     if (typed === text && !finished) {
//       setFinished(true);

//       const finalWpm = (typed.length / 5) / (timeElapsed / 60);

//       socket.emit("playerFinished", {
//         roomCode,
//         wpm: finalWpm.toFixed(2),
//         accuracy: acc.toFixed(2),
//         time: timeElapsed.toFixed(2),
//       });
//     }
//   }, [typed, text, startTime, roomCode, finished]);

//   // TIMER
// useEffect(() => {
//   if (!gameStarted || finished) return;

//   if (timeLeft <= 0) {
//     setFinished(true);

//     const timeTaken = 30;

//     const calculatedWpm =
//       (typed.length / 5) / (timeTaken / 60);

//     socket.emit("playerFinished", {
//       roomCode,
//       wpm: calculatedWpm.toFixed(2),
//       accuracy: accuracy.toFixed(2),
//       time: timeTaken,
//     });

//     return;
//   }

//   const timer = setInterval(() => {
//     setTimeLeft((prev) => prev - 1);
//   }, 1000);

//   return () => clearInterval(timer);
// }, [gameStarted, timeLeft, finished, typed.length, accuracy, roomCode]);

//   // ACTIONS
//   const createRoom = () => socket.emit("createRoom", name);

//   const joinRoom = () => {
//     if (!name || !roomCode) return alert("Enter details");
//     socket.emit("joinRoom", { roomCode, playerName: name });
//   };

//   const startGame = () => {
//     if (players.length < 1) return alert("Need players");
//     socket.emit("startGame", roomCode);
//   };

//   const rematch = () => socket.emit("rematch", roomCode);

//   return (
//     <div style={{ fontFamily: "sans-serif" }}>
//       {gamePhase === "lobby" && (
//         <div style={styles.center}>
//           <div style={styles.card}>
//             <h1>🏁 Typing Race</h1>

//             <input
//               placeholder="Enter name"
//               value={name}
//               onChange={(e) => setName(e.target.value)}
//               style={styles.input}
//             />

//             <button onClick={createRoom} style={styles.button}>
//               Create Room
//             </button>

//             <input
//               placeholder="Room Code"
//               value={roomCode}
//               onChange={(e) => setRoomCode(e.target.value)}
//               style={styles.input}
//             />

//             <button onClick={joinRoom} style={styles.button}>
//               Join Room
//             </button>

//             {roomCode && <h3>Room: {roomCode}</h3>}

//             {players.map((p) => (
//               <p key={p.id}>{p.name}</p>
//             ))}

//             {isHost && (
//               <button onClick={startGame} style={styles.startBtn}>
//                 Start Game
//               </button>
//             )}

//             <h2>{countdown}</h2>
//           </div>
//         </div>
//       )}

//       {gamePhase === "playing" && (
//         <div style={styles.gameContainer}>
//           <div style={styles.topBar}>
//             <h2 style={{ color: timeLeft <= 5 ? "red" : "white" }}>
//               ⏱ {timeLeft}s
//             </h2>
//             <p>WPM: {wpm}</p>
//             <p>Accuracy: {accuracy.toFixed(2)}%</p>
//           </div>

//           <div style={styles.main}>
//             <div style={styles.textBox}>
//               {text &&
//                 text.split("").map((char, i) => {
//                   let color = "#aaa";
//                   if (i < typed.length) {
//                     color =
//                       char === typed[i] ? "#00ff9c" : "#ff4d4d";
//                   }
//                   return <span key={i} style={{ color }}>{char}</span>;
//                 })}
//             </div>

//             <div style={styles.playersBox}>
//               {players.map((p) => (
//                 <div key={p.id}>
//                   <p>{p.name}</p>
//                   <div style={styles.progressBg}>
//                     <div
//                       style={{
//                         width: `${progressMap[p.id] || 0}%`,
//                         ...styles.progressBar,
//                       }}
//                     />
//                   </div>
//                 </div>
//               ))}
//             </div>
//           </div>
//         </div>
//       )}

//       {gamePhase === "results" && (
//         <div style={styles.center}>
//           <div style={styles.card}>
//             <h1>🏆 Leaderboard</h1>

//             {results.map((r, i) => (
//               <div key={i} style={styles.resultRow}>
//                 <span>{i + 1}. {r.name}</span>
//                 <span>{r.wpm} WPM</span>
//                 <span>{r.accuracy}%</span>
//               </div>
//             ))}

//             <button onClick={rematch} style={styles.startBtn}>
//               Rematch
//             </button>
//           </div>
//         </div>
//       )}
//     </div>
//   );
// }

// export default App;

// const styles = {
//   center: {
//     display: "flex",
//     justifyContent: "center",
//     alignItems: "center",
//     height: "100vh",
//     background: "#0f0f0f",
//     color: "#fff",
//   },
//   card: {
//     background: "#1e1e1e",
//     padding: "30px",
//     borderRadius: "12px",
//     textAlign: "center",
//     width: "400px",
//   },
//   input: {
//     width: "100%",
//     padding: "10px",
//     margin: "10px 0",
//     borderRadius: "6px",
//     border: "none",
//   },
//   button: {
//     padding: "10px",
//     width: "100%",
//     marginBottom: "10px",
//   },
//   startBtn: {
//     padding: "12px",
//     width: "100%",
//     background: "#00c853",
//     color: "white",
//     border: "none",
//     marginTop: "10px",
//     fontWeight: "bold",
//   },
//   gameContainer: {
//     padding: "20px",
//     background: "#0f0f0f",
//     color: "#fff",
//     height: "100vh",
//   },
//   topBar: {
//     display: "flex",
//     justifyContent: "space-around",
//     marginBottom: "30px",
//   },
//   main: {
//     display: "flex",
//     justifyContent: "space-between",
//   },
//   textBox: {
//     width: "65%",
//     fontSize: "24px",
//     lineHeight: "1.8",
//     background: "#1e1e1e",
//     padding: "20px",
//     borderRadius: "10px",
//   },
//   playersBox: {
//     width: "30%",
//   },
//   progressBg: {
//     background: "#333",
//     height: "20px",
//     borderRadius: "10px",
//   },
//   progressBar: {
//     height: "100%",
//     background: "#00ff9c",
//     borderRadius: "10px",
//     transition: "width 0.2s linear",
//   },
//   resultRow: {
//     display: "flex",
//     justifyContent: "space-between",
//     margin: "12px 0",
//   },
// };


