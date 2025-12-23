import React, { useEffect, useState, useRef } from 'react';
import { 
  View, StyleSheet, TextInput, Text, TouchableOpacity, FlatList, 
  Keyboard, ActivityIndicator, Platform, PermissionsAndroid, StatusBar, ScrollView
} from 'react-native';
import MapView, { Marker, Polyline, UrlTile } from 'react-native-maps';
import Geolocation from 'react-native-geolocation-service';
import polyline from '@mapbox/polyline';
import { SafeAreaView } from 'react-native-safe-area-context';
import { io } from "socket.io-client";

// ⚠️ MATCH YOUR IP
const SOCKET_URL = 'http://192.168.8.148:3000'; 

const RiderMapScreen = ({ navigation }: any) => {
  const mapRef = useRef<MapView>(null);
  const socket = useRef<any>(null);

  // --- MAP STATE ---
  const [pickup, setPickup] = useState({ latitude: 28.6139, longitude: 77.2090, latitudeDelta: 0.01, longitudeDelta: 0.01 });
  const [destination, setDestination] = useState<any>(null);
  const [routeCoordinates, setRouteCoordinates] = useState<any[]>([]);
  const [tripDistance, setTripDistance] = useState(0); 
  const [selectedVehicle, setSelectedVehicle] = useState('mini'); 
  const [rideStatus, setRideStatus] = useState('IDLE'); 
  const [driverInfo, setDriverInfo] = useState<any>(null);
  const [driverLocation, setDriverLocation] = useState<any>(null);

  // --- SEARCH STATE ---
  const [searchText, setSearchText] = useState('');
  const [suggestions, setSuggestions] = useState<any[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [uiState, setUiState] = useState<'SEARCH' | 'VEHICLE_SELECT' | 'DRIVER_FOUND'>('SEARCH');

  const vehicles = [
    { id: 'bike', name: 'Bike', icon: '🏍️', basePrice: 10, perKm: 5, desc: 'Beat the traffic' },
    { id: 'auto', name: 'Auto', icon: '🛺', basePrice: 15, perKm: 8, desc: 'Budget friendly' },
    { id: 'mini', name: 'Mini', icon: '🚗', basePrice: 20, perKm: 10, desc: 'Comfy hatchbacks' },
    { id: 'prime', name: 'Prime', icon: '🚙', basePrice: 30, perKm: 14, desc: 'Spacious sedans' },
  ];

  useEffect(() => {
    requestLocationPermission();
    socket.current = io(SOCKET_URL);
    
    socket.current.on("ride_accepted", (data: any) => {
      setDriverInfo(data);
      setDriverLocation(data.driverLocation);
      setRideStatus('ACCEPTED');
      setUiState('DRIVER_FOUND');
    });

    socket.current.on("driver_live_location", (location: any) => {
      setDriverLocation(location);
    });

    socket.current.on("ride_status_update", (data: any) => {
      if (data.status === 'ON_TRIP') setRideStatus('ON_TRIP');
    });

    return () => { socket.current.disconnect(); };
  }, []);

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
        const region = { latitude, longitude, latitudeDelta: 0.01, longitudeDelta: 0.01 };
        setPickup(region);
        mapRef.current?.animateToRegion(region, 1000);
      },
      (err) => console.log(err), { enableHighAccuracy: true }
    );
  };

  const recenterMap = () => {
    mapRef.current?.animateToRegion(pickup, 1000);
  };

  // --- SMART SEARCH (Handles Typos) ---
  const searchPlaces = async (text: string) => {
    setSearchText(text);
    if (text.length < 3) return;
    setIsSearching(true);
    try {
      // Photon API is excellent for fuzzy search (spelling mistakes)
      const response = await fetch(`https://photon.komoot.io/api/?q=${text}&limit=5`);
      const data = await response.json();
      setSuggestions(data.features);
    } catch (error) { console.error(error); } 
    finally { setIsSearching(false); }
  };

  const selectPlace = (item: any) => {
    Keyboard.dismiss();
    setSuggestions([]);
    const [lon, lat] = item.geometry.coordinates;
    
    // Formatting name for display
    const name = item.properties.name || item.properties.city || item.properties.street || "Destination";
    setSearchText(name);
    
    const newDest = { latitude: lat, longitude: lon };
    setDestination(newDest);
    setUiState('VEHICLE_SELECT');
    
    mapRef.current?.fitToCoordinates([pickup, newDest], { edgePadding: { top: 100, right: 50, bottom: 400, left: 50 } });
    fetchRoute(pickup, newDest);
  };

  const fetchRoute = async (start: any, end: any) => {
    try {
      const url = `http://router.project-osrm.org/route/v1/driving/${start.longitude},${start.latitude};${end.longitude},${end.latitude}?overview=full&geometries=polyline`;
      const response = await fetch(url);
      const json = await response.json();
      if (json.routes.length > 0) {
        const route = json.routes[0];
        setRouteCoordinates(polyline.decode(route.geometry).map(p => ({ latitude: p[0], longitude: p[1] })));
        setTripDistance(route.distance / 1000);
      }
    } catch (error) { console.error(error); }
  };

  const bookRide = () => {
    setRideStatus('SEARCHING');
    const vehicle = vehicles.find(v => v.id === selectedVehicle);
    const price = Math.round((vehicle?.basePrice || 0) + (tripDistance * (vehicle?.perKm || 0)));
    
    socket.current.emit("request_ride", {
      pickup,
      destination,
      price,
      distance: tripDistance,
      vehicleType: selectedVehicle
    });
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="transparent" translucent />
      
      <MapView ref={mapRef} style={styles.map} initialRegion={pickup}>
        <UrlTile urlTemplate="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" maximumZ={19} flipY={false} />
        <Marker coordinate={pickup}><View style={[styles.dotMarker, { backgroundColor: '#4caf50' }]} /></Marker>
        {destination && <Marker coordinate={destination}><View style={[styles.dotMarker, { backgroundColor: '#f44336' }]} /></Marker>}
        
        {/* Route remains visible even On Trip */}
        {routeCoordinates.length > 0 && <Polyline coordinates={routeCoordinates} strokeWidth={4} strokeColor="black" />}
        
        {driverLocation && (
          <Marker coordinate={driverLocation} anchor={{x:0.5, y:0.5}}>
             <View style={styles.driverMarker}><Text style={{fontSize: 20}}>🚖</Text></View>
          </Marker>
        )}
      </MapView>

      {/* --- UI OVERLAYS --- */}
      {uiState === 'SEARCH' && (
        <SafeAreaView style={styles.topContainer}>
           <View style={styles.searchBarWrapper}>
              {/* Back Button */}
              <TouchableOpacity style={styles.backBtnSquare} onPress={() => navigation.goBack()}>
                <Text style={{fontSize: 18, color: 'black'}}>🔙</Text>
              </TouchableOpacity>
              
              {/* Search Pill */}
              <View style={styles.searchPill}>
                 <View style={styles.greenDot} />
                 <TextInput 
                   style={styles.searchInput} 
                   placeholder="Where are you going?" 
                   placeholderTextColor="#666"
                   value={searchText} 
                   onChangeText={searchPlaces} 
                 />
                 {isSearching && <ActivityIndicator color="black" size="small" />}
              </View>
           </View>

           {/* Suggestions List */}
           {suggestions.length > 0 && (
            <View style={styles.resultsBox}>
              <FlatList data={suggestions} keyExtractor={(item, i) => i.toString()} renderItem={({ item }) => (
                  <TouchableOpacity onPress={() => selectPlace(item)} style={styles.resultItem}>
                    <View style={styles.iconCircle}><Text>📍</Text></View>
                    <View>
                        <Text style={styles.resultTitle}>{item.properties.name || item.properties.street}</Text>
                        <Text style={styles.resultSub}>{item.properties.city}, {item.properties.country}</Text>
                    </View>
                  </TouchableOpacity>
              )}/>
            </View>
           )}
        </SafeAreaView>
      )}

      {/* --- PERMANENT RE-CENTER BUTTON --- */}
      <TouchableOpacity style={styles.recenterBtn} onPress={recenterMap}>
           <Text style={{fontSize: 22}}>🎯</Text>
      </TouchableOpacity>

      {/* --- BOTTOM SHEETS --- */}
      {uiState === 'VEHICLE_SELECT' && (
        <View style={styles.bottomSheet}>
           <Text style={styles.sheetHeader}>Choose a ride</Text>
           <View style={{height: 250}}> 
             <ScrollView>
               {vehicles.map((vehicle) => {
                 const price = Math.round(vehicle.basePrice + (tripDistance * vehicle.perKm));
                 return (
                   <TouchableOpacity key={vehicle.id} style={[styles.vehicleRow, selectedVehicle === vehicle.id && styles.selectedRow]} onPress={() => setSelectedVehicle(vehicle.id)}>
                      <View style={{flexDirection:'row', alignItems:'center'}}>
                        <Text style={{fontSize:24, marginRight:10}}>{vehicle.icon}</Text>
                        <View>
                            <Text style={styles.vehicleName}>{vehicle.name}</Text>
                            <Text style={styles.vehicleDesc}>{vehicle.desc}</Text>
                        </View>
                      </View>
                      <Text style={styles.vehiclePrice}>₹{price}</Text>
                   </TouchableOpacity>
                 );
               })}
             </ScrollView>
           </View>
           <View style={styles.footer}>
             {rideStatus === 'SEARCHING' ? (
                <View style={styles.loadingBtn}><ActivityIndicator color="white" /><Text style={styles.btnText}> Connecting...</Text></View>
             ) : (
                <TouchableOpacity style={styles.bookBtn} onPress={bookRide}><Text style={styles.btnText}>Confirm Ride</Text></TouchableOpacity>
             )}
           </View>
        </View>
      )}

      {uiState === 'DRIVER_FOUND' && driverInfo && (
        <View style={styles.bottomSheet}>
           <Text style={styles.driverTitle}>Driver Coming</Text>
           <View style={styles.otpContainer}><Text style={styles.otpLabel}>OTP</Text><Text style={styles.otpValue}>{driverInfo.otp}</Text></View>
           <View style={styles.driverCard}><Text style={{fontSize:30, marginRight:10}}>👮</Text><Text style={{fontWeight:'bold'}}>Ram Kumar • Swift</Text></View>
           {rideStatus === 'ON_TRIP' && <View style={styles.tripBadge}><Text style={{color:'white', fontWeight:'bold'}}>ON TRIP - ENJOY RIDE</Text></View>}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f5f5f5' },
  map: { flex: 1 },
  dotMarker: { width: 20, height: 20, borderRadius: 10, borderWidth: 3, borderColor: 'white', elevation: 5 },
  driverMarker: { backgroundColor: 'white', padding: 5, borderRadius: 20, borderWidth: 1, borderColor: 'black', elevation: 5 },
  
  // Search UI
  topContainer: { position: 'absolute', top: 0, width: '100%', padding: 20, paddingTop: 40 },
  searchBarWrapper: { flexDirection: 'row', alignItems: 'center' },
  backBtnSquare: { width: 45, height: 45, backgroundColor: 'white', borderRadius: 12, justifyContent: 'center', alignItems: 'center', marginRight: 10, elevation: 8, shadowColor:'#000', shadowOpacity:0.1, shadowRadius:4 },
  searchPill: { flex: 1, flexDirection: 'row', alignItems: 'center', backgroundColor: 'white', height: 50, borderRadius: 25, paddingHorizontal: 15, elevation: 10, shadowColor:'#000', shadowOpacity:0.1, shadowRadius:4 },
  greenDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#00c853', marginRight: 10 },
  searchInput: { flex: 1, fontSize: 16, color: '#000', fontWeight: '600' },
  
  // Results UI
  resultsBox: { backgroundColor: 'white', marginTop: 15, borderRadius: 15, elevation: 5, padding: 5, maxHeight: 300 },
  resultItem: { flexDirection:'row', padding: 15, borderBottomWidth: 1, borderBottomColor: '#f0f0f0', alignItems:'center' },
  iconCircle: { width:32, height:32, backgroundColor:'#f5f5f5', borderRadius:16, justifyContent:'center', alignItems:'center', marginRight:12 },
  resultTitle: { fontWeight: 'bold', color: '#000', fontSize: 15 },
  resultSub: { color: 'gray', fontSize: 12 },

  // Recenter Button
  recenterBtn: { position: 'absolute', right: 20, bottom: 420, width: 50, height: 50, backgroundColor: 'white', borderRadius: 25, justifyContent: 'center', alignItems: 'center', elevation: 5, shadowColor: '#000', shadowOpacity: 0.3 },

  // Bottom Sheet
  bottomSheet: { position: 'absolute', bottom: 0, width: '100%', backgroundColor: 'white', borderTopLeftRadius: 25, borderTopRightRadius: 25, padding: 20, elevation: 20, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 10 },
  sheetHeader: { fontSize: 20, fontWeight: 'bold', marginBottom: 15, color: '#000' },
  vehicleRow: { flexDirection: 'row', justifyContent: 'space-between', padding: 15, borderRadius: 12, marginBottom: 8, borderWidth: 1, borderColor: '#eee' },
  selectedRow: { backgroundColor: '#f0f9ff', borderColor: '#2196f3', borderWidth: 1.5 },
  vehicleName: { fontSize: 16, fontWeight: 'bold', color: '#000' },
  vehicleDesc: { fontSize: 12, color:'gray' },
  vehiclePrice: { fontSize: 18, fontWeight: 'bold', color: '#000' },
  footer: { marginTop: 10 },
  bookBtn: { backgroundColor: '#000', padding: 18, borderRadius: 15, alignItems: 'center' },
  loadingBtn: { backgroundColor: '#333', padding: 18, borderRadius: 15, alignItems: 'center', flexDirection: 'row', justifyContent: 'center' },
  btnText: { color: 'white', fontSize: 18, fontWeight: 'bold' },

  // Driver Found UI
  driverTitle: { fontSize: 20, fontWeight: 'bold', textAlign: 'center', marginBottom: 20, color: '#000' },
  otpContainer: { flexDirection: 'row', justifyContent: 'space-between', backgroundColor: '#f5f5f5', padding: 20, borderRadius: 15, alignItems: 'center', marginBottom: 20 },
  otpLabel: { fontWeight: 'bold', fontSize: 16, color:'#555' },
  otpValue: { fontSize: 28, fontWeight: 'bold', letterSpacing: 3, color:'#000' },
  driverCard: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', padding: 10 },
  tripBadge: { marginTop: 15, backgroundColor: '#2e7d32', padding: 12, alignItems: 'center', borderRadius: 10 }
});

export default RiderMapScreen;