import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, StatusBar, Dimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

interface Props {
  navigation: any;
}

const RoleSelectionScreen: React.FC<Props> = ({ navigation }) => {

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#f8f9fa" />
      
      {/* 1. Header Section */}
      <View style={styles.header}>
        <Text style={styles.logoText}>RideWave</Text>
        <Text style={styles.subText}>How would you like to continue?</Text>
      </View>

      {/* 2. Selection Cards */}
      <View style={styles.content}>
        
        {/* RIDER CARD */}
        <TouchableOpacity 
          activeOpacity={0.9}
          style={[styles.card, styles.riderCard]}
          onPress={() => navigation.navigate('RiderMap')} 
        >
          <View style={styles.iconCircle}>
            <Text style={styles.icon}>🚗</Text>
          </View>
          <View>
            <Text style={styles.cardTitle}>Get a Ride</Text>
            <Text style={styles.cardSubtitle}>Book a cab, auto, or bike to your destination.</Text>
          </View>
        </TouchableOpacity>

        {/* DRIVER CARD */}
        <TouchableOpacity 
          activeOpacity={0.9}
          style={[styles.card, styles.driverCard]}
          onPress={() => navigation.navigate('DriverHome')}
        >
          <View style={[styles.iconCircle, styles.driverIconCircle]}>
            <Text style={styles.icon}>👮</Text>
          </View>
          <View>
            <Text style={[styles.cardTitle, styles.driverText]}>Offer a Ride</Text>
            <Text style={[styles.cardSubtitle, styles.driverSubText]}>Become a captain, drive your vehicle and earn.</Text>
          </View>
        </TouchableOpacity>

      </View>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8f9fa', // Light grey background
    paddingHorizontal: 20,
  },
  header: {
    marginTop: 40,
    marginBottom: 30,
  },
  logoText: {
    fontSize: 32,
    fontWeight: '800',
    color: '#1a1a1a',
    letterSpacing: -1,
  },
  subText: {
    fontSize: 16,
    color: '#666',
    marginTop: 5,
  },
  content: {
    flex: 1,
    gap: 20, // Spacing between cards
  },
  card: {
    width: '100%',
    padding: 25,
    borderRadius: 24,
    height: 200,
    justifyContent: 'space-between',
    elevation: 8, // Android Shadow
    shadowColor: '#000', // iOS Shadow
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
  },
  riderCard: {
    backgroundColor: '#ffffff',
  },
  driverCard: {
    backgroundColor: '#1a1a1a', // Dark theme for Driver
  },
  iconCircle: {
    width: 50,
    height: 50,
    backgroundColor: '#f0f2f5',
    borderRadius: 15,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 15,
  },
  driverIconCircle: {
    backgroundColor: '#333',
  },
  icon: {
    fontSize: 24,
  },
  cardTitle: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#1a1a1a',
    marginBottom: 5,
  },
  cardSubtitle: {
    fontSize: 14,
    color: '#666',
    lineHeight: 20,
    width: '90%',
  },
  driverText: {
    color: 'white',
  },
  driverSubText: {
    color: '#aaa',
  },
});

export default RoleSelectionScreen;