const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');

const app = express();
app.use(cors());

const server = http.createServer(app);

// Initialize Socket.io
const io = new Server(server, {
  cors: {
    origin: "*", // Allow all connections (App, Simulator, etc.)
    methods: ["GET", "POST"]
  }
});

// --- 📦 IN-MEMORY DATABASE ---
let drivers = {};    // Stores online drivers: { socketId: { location, status } }
let rides = {};      // Stores active rides: { rideId: { riderId, driverId, otp, ... } }

// Helper: Generate 4-digit OTP
const generateOTP = () => Math.floor(1000 + Math.random() * 9000).toString();

io.on('connection', (socket) => {
  console.log(`🔌 User Connected: ${socket.id}`);

  // ---------------------------------------------------------
  // 1️⃣ DRIVER EVENTS
  // ---------------------------------------------------------

  // Driver Goes Online
  socket.on('driver_login', (location) => {
    console.log(`🚕 Driver ${socket.id} is Online`);
    drivers[socket.id] = {
      id: socket.id,
      location: location,
      isAvailable: true
    };
  });

  // Driver Accepts a Ride
  socket.on('accept_ride', ({ rideId, driverLocation }) => {
    // 1. Generate OTP
    const otp = generateOTP();

    // 2. Create Ride Session
    // We attach the 'otp' here so we can verify it later
    rides[rideId] = {
      ...rides[rideId], // Keep existing data (pickup, dest, price)
      driverId: socket.id,
      status: 'ACCEPTED',
      otp: otp
    };

    // Mark driver as Busy
    if (drivers[socket.id]) drivers[socket.id].isAvailable = false;

    console.log(`✅ Ride Accepted by ${socket.id}. OTP: ${otp}`);

    // 3. Notify RIDER: "Driver Found"
    // We send the OTP to the Rider so they can share it
    io.to(rideId).emit('ride_accepted', {
      driverId: socket.id,
      driverLocation: driverLocation,
      otp: otp,
      driverName: "Ram Kumar", // You can make this dynamic later
      vehicleNumber: "DL-01-AB-1234",
      carModel: "Swift Dzire"
    });

    // 4. Notify DRIVER: "Success, go to pickup"
    io.to(socket.id).emit('ride_status_update', { status: 'ACCEPTED' });
  });

  // Driver Verifies OTP (Start Trip)
  socket.on('verify_otp', ({ rideId, enteredOtp }) => {
    const ride = rides[rideId];
    
    if (ride && ride.otp === enteredOtp) {
      ride.status = 'ON_TRIP';
      
      console.log(`🚀 OTP Verified! Trip Started for Ride: ${rideId}`);

      // Notify BOTH parties to switch UI to "Navigation Mode"
      io.to(ride.riderId).emit('ride_status_update', { status: 'ON_TRIP' });
      io.to(ride.driverId).emit('ride_status_update', { status: 'ON_TRIP' });

    } else {
      console.log(`❌ Invalid OTP. Driver entered: ${enteredOtp}`);
      // Optional: Emit error back to driver
    }
  });

  // Driver Completes Ride
  socket.on('complete_ride', ({ rideId }) => {
    const ride = rides[rideId];
    if (ride) {
      console.log(`🏁 Ride Completed: ${rideId}`);
      
      // Notify Rider to show "Pay Cash" screen
      io.to(ride.riderId).emit('ride_status_update', { status: 'COMPLETED' });

      // Free up the Driver
      if (drivers[ride.driverId]) {
        drivers[ride.driverId].isAvailable = true;
      }

      // Cleanup
      delete rides[rideId];
    }
  });

  // Driver Sends Live Location
  socket.on('driver_location_update', ({ rideId, location }) => {
    const ride = rides[rideId];
    // Only forward location if ride exists and has a Rider
    if (ride && ride.riderId) {
      io.to(ride.riderId).emit('driver_live_location', location);
    }
  });


  // ---------------------------------------------------------
  // 2️⃣ RIDER EVENTS
  // ---------------------------------------------------------

  // Rider Requests a Ride
  socket.on('request_ride', (rideData) => {
    console.log(`🔔 New Request from ${socket.id} (${rideData.vehicleType})`);

    // Store basic ride info pending acceptance
    rides[socket.id] = {
      rideId: socket.id,
      riderId: socket.id,
      pickup: rideData.pickup,
      destination: rideData.destination,
      price: rideData.price
    };

    // Broadcast to ALL Online Drivers
    // (In a real app, you would filter this by radius)
    socket.broadcast.emit('new_ride_request', {
      rideId: socket.id,
      riderId: socket.id,
      ...rideData // Contains pickup, destination, price, distance, vehicleType
    });
  });

  // ---------------------------------------------------------
  // 3️⃣ DISCONNECT
  // ---------------------------------------------------------
  socket.on('disconnect', () => {
    console.log(`❌ User Disconnected: ${socket.id}`);
    if (drivers[socket.id]) {
      delete drivers[socket.id];
    }
  });
});

const PORT = 3000;
server.listen(PORT, () => {
  console.log(`
  ==========================================
  🚀  RideWave Backend Running on Port ${PORT}
  ==========================================
  `);
});