import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

// Import your screens
import RoleSelectionScreen from '../screens/RoleSelectionScreen';
import RiderMapScreen from '../screens/RiderMapScreen';
import DriverHomeScreen from '../screens/DriverHomeScreen'; // <--- Added this import

const Stack = createNativeStackNavigator();

const AppNavigator = () => {
  return (
    <NavigationContainer>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        
        {/* Screen 1: The Selection Screen */}
        <Stack.Screen name="RoleSelection" component={RoleSelectionScreen} />
        
        {/* Screen 2: The Rider Map Screen */}
        <Stack.Screen name="RiderMap" component={RiderMapScreen} />

        {/* Screen 3: The Driver Dashboard (Added) */}
        <Stack.Screen name="DriverHome" component={DriverHomeScreen} />
        
      </Stack.Navigator>
    </NavigationContainer>
  );
};

export default AppNavigator;