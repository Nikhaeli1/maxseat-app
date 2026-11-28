import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import HomeScreen      from '../screens/passenger/HomeScreen';
import MapScreen       from '../screens/passenger/MapScreen';
import MyReportsScreen from '../screens/passenger/MyReportsScreen';
import ProfileScreen   from '../screens/passenger/ProfileScreen';
import { COLORS, ROLE, IS_DARK, SOFT, themed } from '../theme';
import Icon from '../components/Icon';

const Tab = createBottomTabNavigator();
const T   = ROLE.passenger;

function TabIcon({ icon, focused, color }) {
  return (
    <View style={[tabStyles.iconWrap, focused && tabStyles.iconOn]}>
      <Icon name={focused ? icon : `${icon}-outline`} size={21} color={color} />
    </View>
  );
}

// Soft UI: the bar is a raised pill floating above the page; the open tab is a raised tile
function TabBackground() {
  return (
    <View style={tabStyles.bg} pointerEvents="none">
      <View style={tabStyles.pill} />
    </View>
  );
}

const tabStyles = themed(() => ({
  iconWrap: { width: 46, height: 36, justifyContent: 'center', alignItems: 'center', borderRadius: 14 },
  iconOn:   { backgroundColor: SOFT.card, boxShadow: SOFT.raisedSm },
  bg:       { ...StyleSheet.absoluteFillObject, backgroundColor: SOFT.bg },
  pill:     { position: 'absolute', left: 14, right: 14, top: 6, bottom: 14, borderRadius: 26, backgroundColor: SOFT.card, boxShadow: SOFT.raised },
}));

export default function PassengerTabs() {
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarStyle: {
          backgroundColor: SOFT.bg,
          borderTopWidth:  0,
          elevation:       0,
          height:          100,
          paddingTop:      14,
          paddingBottom:   24,
          paddingHorizontal: 18,
        },
        tabBarBackground: () => <TabBackground />,
        tabBarIconStyle:  { width: 46, height: 36 },
        tabBarActiveTintColor:   IS_DARK ? COLORS.alert : COLORS.primary,
        tabBarInactiveTintColor: COLORS.textSecondary,
        tabBarLabelStyle:        { fontSize: 11.5, fontFamily: 'Outfit_SemiBold', fontWeight: '700', marginTop: 4 },
      }}
    >
      <Tab.Screen
        name="PUVs"
        component={HomeScreen}
        options={{
          tabBarLabel: 'PUVs',
          tabBarIcon: ({ focused, color }) => <TabIcon icon="bus" focused={focused} color={color} />,
        }}
      />
      <Tab.Screen
        name="MapTab"
        component={MapScreen}
        options={{
          tabBarLabel: 'Live Map',
          tabBarIcon: ({ focused, color }) => <TabIcon icon="map" focused={focused} color={color} />,
        }}
      />
      <Tab.Screen
        name="Reports"
        component={MyReportsScreen}
        options={{
          tabBarLabel: 'My Reports',
          tabBarIcon: ({ focused, color }) => <TabIcon icon="megaphone" focused={focused} color={color} />,
        }}
      />
      <Tab.Screen
        name="Profile"
        component={ProfileScreen}
        options={{
          tabBarLabel: 'Profile',
          tabBarIcon: ({ focused, color }) => <TabIcon icon="person" focused={focused} color={color} />,
        }}
      />
    </Tab.Navigator>
  );
}