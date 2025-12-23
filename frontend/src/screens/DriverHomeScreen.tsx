import React, { useState, useEffect, useRef } from 'react';
import { 
  View, Text, StyleSheet, TouchableOpacity, Alert, Platform, PermissionsAndroid, 
  StatusBar, Modal, TextInput, KeyboardAvoidingView, ScrollView
} from 'react-native';
import MapView, { Marker, Polyline, UrlTile } from 'react-native-maps';
import Geolocation from 'react-native-geolocation-service';
import polyline from '@mapbox/polyline';
import { io } from "socket.io-client";
import { SafeAreaView } from 'react-native-safe-area-context';

// ⚠️ MATCH YOUR IP
const SOCKET_URL = 'http://192.168.8.148:3000'; 

const DriverHomeScreen = ({ navigation }: any) => {
  const socket = useRef<any>(null);
  const mapRef = useRef<MapView>(null);

  // --- STATE ---
  const [location, setLocation] = useState({ latitude: 28.6139, longitude: 77.2090, latitudeDelta: 0.005, longitudeDelta: 0.005 });
  const [isOnline, setIsOnline] = useState(false);
  const [earnings, setEarnings] = useState(150); 
  
  // RIDE STATE
  const [request, setRequest] = useState<any>(null); 
  const [currentRide, setCurrentRide] = useState<any>(null); 
  const [rideStatus, setRideStatus] = useState<'IDLE' | 'ACCEPTED' | 'ARRIVED' | 'ON_TRIP'>('IDLE');
  const [otpInput, setOtpInput] = useState('');
  const [routeCoordinates, setRouteCoordinates] = useState<any[]>([]);

  useEffect(() => {
    requestLocationPermission();
    socket.current = io(SOCKET_URL);
    
    socket.current.on("new_ride_request", (data: any) => setRequest(data));
    
    socket.current.on("ride_status_update", (data: any) => {
      if (data.status === 'ON_TRIP') {
        setRideStatus('ON_TRIP');
        Alert.alert("Success", "OTP Verified! Trip Started.");
        fetchRoute(location, currentRide.destination);
      }
    });

    return () => { socket.current.disconnect(); };
  }, [currentRide]);

  // --- LIVE TRACKING ---
  useEffect(() => {
    let interval: ReturnType<typeof setInterval>;
    if (isOnline || rideStatus !== 'IDLE') {
      interval = setInterval(() => {
        setLocation(prev => {
          const newLat = prev.latitude + 0.0001; 
          const newLon = prev.longitude + 0.0001;
          const newLoc = { ...prev, latitude: newLat, longitude: newLon };
          
          if (currentRide) {
            socket.current.emit("driver_location_update", {
              rideId: currentRide.rideId,
              location: newLoc
            });
          }
          return newLoc;
        });
      }, 3000);
    }
    return () => clearInterval(interval);
  }, [isOnline, rideStatus, currentRide]);

  const requestLocationPermission = async () => {
    if (Platform.OS === 'android') {
      const granted = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.ACCESS_FINE_LOCATION);
      if (granted === PermissionsAndroid.RESULTS.GRANTED) getCurrentLocation();
    } else { getCurrentLocation(); }
  };

  const getCurrentLocation = () => {
    Geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords;
        const region = { latitude, longitude, latitudeDelta: 0.005, longitudeDelta: 0.005 };
        setLocation(region);
        mapRef.current?.animateToRegion(region, 1000);
      },
      (err) => console.log(err), { enableHighAccuracy: true }
    );
  };

  const recenterMap = () => {
    mapRef.current?.animateToRegion({ ...location, latitudeDelta: 0.005, longitudeDelta: 0.005 }, 1000);
  };

  const fetchRoute = async (start: any, end: any) => {
    try {
      const url = `http://router.project-osrm.org/route/v1/driving/${start.longitude},${start.latitude};${end.longitude},${end.latitude}?overview=full&geometries=polyline`;
      const response = await fetch(url);
      const json = await response.json();
      if (json.routes.length > 0) {
        const points = polyline.decode(json.routes[0].geometry);
        const coords = points.map(point => ({ latitude: point[0], longitude: point[1] }));
        setRouteCoordinates(coords);
        mapRef.current?.fitToCoordinates(coords, { edgePadding: { top: 50, right: 50, bottom: 350, left: 50 } });
      }
    } catch (error) { console.error("Routing Error:", error); }
  };

  const toggleOnline = () => {
    if (isOnline) {
      setIsOnline(false);
    } else {
      setIsOnline(true);
      socket.current.emit("driver_login", location);
      Alert.alert("You are Online", "Waiting for rides...");
    }
  };

  const acceptRide = () => {
    if (!request) return;
    setCurrentRide(request);
    setRequest(null);
    setRideStatus('ACCEPTED');
    socket.current.emit("accept_ride", { rideId: request.rideId, driverLocation: location });
    fetchRoute(location, request.pickup);
  };

  const verifyOtp = () => {
    if (otpInput.length !== 4) { Alert.alert("Error", "Enter 4-digit OTP"); return; }
    socket.current.emit("verify_otp", { rideId: currentRide.rideId, enteredOtp: otpInput });
  };

  const endRide = () => {
    socket.current.emit("complete_ride", { rideId: currentRide.rideId });
    setRideStatus('IDLE');
    setCurrentRide(null);
    setOtpInput('');
    setRouteCoordinates([]);
    setEarnings(prev => prev + parseInt(currentRide.price));
    Alert.alert("Ride Completed", `You earned ₹${currentRide.price}`);
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" translucent backgroundColor="transparent" />

      {/* --- MAP BACKGROUND --- */}
      <MapView ref={mapRef} style={styles.map} initialRegion={location}>
        <UrlTile urlTemplate="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" maximumZ={19} flipY={false} />
        
        <Marker coordinate={location} anchor={{x: 0.5, y: 0.5}}>
          <View style={styles.carMarker}><Text style={{fontSize: 24}}>🚖</Text></View>
        </Marker>
        
        {currentRide && rideStatus !== 'ON_TRIP' && (
          <Marker coordinate={currentRide.pickup} pinColor="green" title="PICKUP HERE" />
        )}

        {currentRide && rideStatus === 'ON_TRIP' && (
          <Marker coordinate={currentRide.destination} pinColor="red" title="DROP HERE" />
        )}

        {routeCoordinates.length > 0 && (
          <Polyline coordinates={routeCoordinates} strokeWidth={5} strokeColor="#2196f3" />
        )}
      </MapView>

      {/* --- NEW HEADER (Back Button + Status) --- */}
      <SafeAreaView style={styles.headerContainer} edges={['top']}>
        <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
           <Text style={{fontSize: 20, color: 'black'}}>🔙</Text>
        </TouchableOpacity>

        <View style={[styles.statusPill, isOnline ? styles.onlinePill : styles.offlinePill]}>
           <View style={[styles.statusDot, isOnline ? {backgroundColor: '#4caf50'} : {backgroundColor: '#f44336'}]} />
           <Text style={styles.statusText}>{isOnline ? "ONLINE" : "OFFLINE"}</Text>
        </View>
      </SafeAreaView>

      {/* --- RE-CENTER BUTTON --- */}
      <TouchableOpacity style={styles.recenterBtn} onPress={recenterMap}>
          <Text style={{fontSize: 22}}>🎯</Text>
      </TouchableOpacity>

      {/* --- REQUEST MODAL (Job Card Style) --- */}
      <Modal visible={!!request} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.requestCard}>
            <View style={styles.reqHeader}>
                <Text style={styles.reqTitle}>New Trip Request</Text>
                <Text style={styles.reqPrice}>₹{request?.price}</Text>
            </View>
            
            <View style={styles.reqDetails}>
                <Text style={styles.reqLabel}>📍 Distance</Text>
                <Text style={styles.reqValue}>{request?.distance.toFixed(1)} km away</Text>
            </View>

            <View style={styles.reqDetails}>
                <Text style={styles.reqLabel}>🚗 Type</Text>
                <Text style={styles.reqValue}>{request?.vehicleType?.toUpperCase() || 'RIDE'}</Text>
            </View>

            <View style={styles.reqActions}>
                <TouchableOpacity style={styles.declineBtn} onPress={() => setRequest(null)}>
                    <Text style={styles.declineText}>Decline</Text>
                </TouchableOpacity>
                <TouchableOpacity style={styles.acceptBtn} onPress={acceptRide}>
                    <Text style={styles.acceptText}>ACCEPT</Text>
                </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* --- BOTTOM DASHBOARD --- */}
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.keyboardView}>
        
        {/* IDLE STATE DASHBOARD */}
        {rideStatus === 'IDLE' && (
          <View style={styles.dashboard}>
            <View style={styles.handle} />
            
            <View style={styles.statsRow}>
              <View style={styles.statItem}>
                  <Text style={styles.statLabel}>Today's Earnings</Text>
                  <Text style={styles.statValue}>₹{earnings}</Text>
              </View>
              <View style={styles.statItem}>
                  <Text style={styles.statLabel}>Total Trips</Text>
                  <Text style={styles.statValue}>5</Text>
              </View>
            </View>
            
            <TouchableOpacity 
                activeOpacity={0.8}
                style={[styles.mainButton, isOnline ? styles.btnStop : styles.btnStart]} 
                onPress={toggleOnline}
            >
              <Text style={styles.btnText}>{isOnline ? "GO OFFLINE" : "GO ONLINE"}</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* ACTIVE RIDE SHEETS */}
        {rideStatus !== 'IDLE' && (
          <View style={styles.activeRideSheet}>
            
            {/* 1. Going to Pickup */}
            {rideStatus === 'ACCEPTED' && (
              <View>
                <Text style={styles.rideHeader}>Pickup Passenger</Text>
                <View style={styles.infoRow}>
                    <Text>📍 Pickup at:</Text>
                    <Text style={{fontWeight: 'bold'}}> Green Pin Location</Text>
                </View>
                <TouchableOpacity style={styles.actionBtn} onPress={() => setRideStatus('ARRIVED')}>
                  <Text style={styles.btnText}>I'VE ARRIVED</Text>
                </TouchableOpacity>
              </View>
            )}

            {/* 2. OTP Entry */}
            {rideStatus === 'ARRIVED' && (
              <ScrollView>
                <Text style={styles.rideHeader}>Verify Trip</Text>
                
                <View style={styles.tripInfoCard}>
                  <View style={styles.tripRow}>
                    <Text style={styles.infoLabel}>DESTINATION</Text>
                    <Text style={styles.infoValue}>Map Drop Location</Text>
                  </View>
                  <View style={styles.divider} />
                  <View style={styles.tripRow}>
                    <Text style={styles.infoLabel}>EARNINGS</Text>
                    <Text style={[styles.infoValue, {color: '#2e7d32'}]}>₹{currentRide?.price}</Text>
                  </View>
                </View>

                <TextInput 
                  style={styles.otpInput} 
                  placeholder="Enter OTP" 
                  keyboardType="numeric"
                  maxLength={4}
                  value={otpInput}
                  onChangeText={setOtpInput}
                />
                <TouchableOpacity style={[styles.actionBtn, {backgroundColor: '#2e7d32'}]} onPress={verifyOtp}>
                  <Text style={styles.btnText}>START TRIP</Text>
                </TouchableOpacity>
              </ScrollView>
            )}

            {/* 3. On Trip */}
            {rideStatus === 'ON_TRIP' && (
              <View>
                <Text style={[styles.rideHeader, {color:'#2e7d32'}]}>On Trip</Text>
                <Text style={{textAlign:'center', marginBottom:15, color:'gray'}}>Follow route to destination</Text>
                <TouchableOpacity style={[styles.actionBtn, {backgroundColor: '#d32f2f'}]} onPress={endRide}>
                  <Text style={styles.btnText}>COMPLETE RIDE</Text>
                </TouchableOpacity>
              </View>
            )}

          </View>
        )}
      </KeyboardAvoidingView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'white' },
  map: { flex: 1 },
  carMarker: { backgroundColor: 'white', width: 44, height: 44, borderRadius: 22, justifyContent: 'center', alignItems: 'center', elevation: 6, borderWidth: 2, borderColor: '#212121' },
  
  // Header
  headerContainer: { position: 'absolute', top: 20, width: '100%', flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 20, zIndex: 10 },
  backButton: { width: 45, height: 45, backgroundColor: 'white', borderRadius: 12, justifyContent: 'center', alignItems: 'center', elevation: 5, shadowColor: '#000', shadowOpacity: 0.2 },
  statusPill: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'white', paddingHorizontal: 15, height: 45, borderRadius: 25, elevation: 5 },
  statusDot: { width: 10, height: 10, borderRadius: 5, marginRight: 8 },
  statusText: { fontWeight: 'bold', fontSize: 14, color: '#333' },
  onlinePill: { borderColor: '#4caf50', borderWidth: 1 },
  offlinePill: { borderColor: '#f44336', borderWidth: 1 },

  // Re-center Btn
  recenterBtn: { position: 'absolute', right: 20, bottom: 380, width: 50, height: 50, backgroundColor: 'white', borderRadius: 25, justifyContent: 'center', alignItems: 'center', elevation: 5, shadowColor: '#000', shadowOpacity: 0.3 },

  // Keyboard Fix
  keyboardView: { position: 'absolute', bottom: 0, width: '100%' },

  // Dashboard
  dashboard: { backgroundColor: 'white', borderTopLeftRadius: 25, borderTopRightRadius: 25, padding: 25, elevation: 20, shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 10 },
  handle: { width: 40, height: 5, backgroundColor: '#e0e0e0', borderRadius: 3, alignSelf: 'center', marginBottom: 20 },
  
  statsRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 25 },
  statItem: { alignItems: 'center', flex: 1, padding: 10, backgroundColor: '#f9f9f9', borderRadius: 12, marginHorizontal: 5 },
  statLabel: { fontSize: 12, color: 'gray', fontWeight: '600', marginBottom: 5, textTransform: 'uppercase' },
  statValue: { fontSize: 22, fontWeight: '800', color: '#333' },

  // Buttons
  mainButton: { paddingVertical: 18, borderRadius: 15, alignItems: 'center', elevation: 3 },
  btnStart: { backgroundColor: '#1a1a1a' },
  btnStop: { backgroundColor: '#d32f2f' },
  btnText: { color: 'white', fontSize: 16, fontWeight: 'bold', letterSpacing: 1 },

  // Request Modal
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', padding: 20 },
  requestCard: { backgroundColor: 'white', borderRadius: 20, padding: 25, elevation: 10 },
  reqHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 },
  reqTitle: { fontSize: 18, fontWeight: 'bold', color: '#333' },
  reqPrice: { fontSize: 24, fontWeight: '800', color: '#2e7d32' },
  reqDetails: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 10 },
  reqLabel: { color: 'gray', fontSize: 16 },
  reqValue: { fontWeight: 'bold', fontSize: 16 },
  
  reqActions: { flexDirection: 'row', marginTop: 20, gap: 10 },
  acceptBtn: { flex: 1, backgroundColor: '#1a1a1a', padding: 15, borderRadius: 12, alignItems: 'center' },
  acceptText: { color: 'white', fontWeight: 'bold', fontSize: 16 },
  declineBtn: { flex: 1, backgroundColor: '#ffebee', padding: 15, borderRadius: 12, alignItems: 'center' },
  declineText: { color: '#d32f2f', fontWeight: 'bold', fontSize: 16 },

  // Active Ride Sheet
  activeRideSheet: { backgroundColor: 'white', borderTopLeftRadius: 25, borderTopRightRadius: 25, padding: 25, elevation: 20, paddingBottom: 40 },
  rideHeader: { fontSize: 22, fontWeight: '800', marginBottom: 15, color: '#333' },
  infoRow: { flexDirection: 'row', marginBottom: 20, alignItems: 'center' },
  actionBtn: { backgroundColor: '#1976d2', padding: 16, borderRadius: 12, alignItems: 'center', width: '100%' },

  // Trip Info Card
  tripInfoCard: { backgroundColor: '#f5f5f5', padding: 20, borderRadius: 15, marginBottom: 20 },
  tripRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  infoLabel: { fontSize: 12, color: 'gray', fontWeight: 'bold' },
  infoValue: { fontSize: 16, fontWeight: 'bold', color: '#333' },
  divider: { height: 1, backgroundColor: '#ddd', marginVertical: 12 },
  otpInput: { borderWidth: 1, borderColor: '#e0e0e0', borderRadius: 12, padding: 16, fontSize: 24, textAlign: 'center', letterSpacing: 8, marginBottom: 15, backgroundColor: '#fafafa', fontWeight: 'bold' },
});

export default DriverHomeScreen;