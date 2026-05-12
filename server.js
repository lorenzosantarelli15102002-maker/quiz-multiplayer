const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');

const app = express();
const server = http.createServer(app);
const io = new Server(server);

app.use(express.static('public'));

const questions = JSON.parse(fs.readFileSync('./questions.json'));

const rooms = {};

function generatePin() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

io.on('connection', (socket) => {

  socket.on('createRoom', () => {

    const pin = generatePin();

    rooms[pin] = {
      players: {},
      currentQuestion: null,
      leaderboard: {},
      answers: {},
      started: false
    };

    socket.join(pin);

    socket.emit('roomCreated', pin);
  });

  socket.on('joinRoom', ({ pin, nickname }) => {

    if (!rooms[pin]) {
      socket.emit('errorMessage', 'Stanza inesistente');
      return;
    }

    socket.join(pin);

    rooms[pin].players[socket.id] = {
      nickname,
      score: 0
    };

    io.to(pin).emit('playersUpdated', rooms[pin].players);
  });

  socket.on('startGame', ({ pin }) => {

    rooms[pin].started = true;

    io.to(pin).emit('gameStarted');

    io.to(pin).emit('questions', questions);
  });

  socket.on('selectQuestion', ({ pin, question }) => {

    rooms[pin].currentQuestion = question;
    rooms[pin].answers = {};

    io.to(pin).emit('questionSelected', question);

    let timeLeft = 20;

    const timer = setInterval(() => {

      io.to(pin).emit('timer', timeLeft);

      timeLeft--;

      if (timeLeft < 0) {
        clearInterval(timer);

        io.to(pin).emit('showAnswer', question.answer);

        io.to(pin).emit('leaderboard', rooms[pin].players);
      }

    }, 1000);

  });

  socket.on('submitAnswer', ({ pin, answer }) => {

    const room = rooms[pin];

    if (!room) return;

    const player = room.players[socket.id];

    if (!player) return;

    room.answers[socket.id] = answer;

    const correctAnswer = room.currentQuestion.answer
      .toLowerCase()
      .trim();

    if (answer.toLowerCase().trim() === correctAnswer) {
      player.score += room.currentQuestion.points;

      socket.emit('answerResult', true);

    } else {
      socket.emit('answerResult', false);
    }

    io.to(pin).emit('leaderboard', room.players);
  });

  socket.on('disconnect', () => {

    Object.keys(rooms).forEach(pin => {

      if (rooms[pin].players[socket.id]) {
        delete rooms[pin].players[socket.id];

        io.to(pin).emit('playersUpdated', rooms[pin].players);
      }

    });

  });

});

const PORT = process.env.PORT || 3000;

server.listen(PORT, () => {
  console.log(`Server attivo sulla porta ${PORT}`);
});
