import React, { useEffect } from 'react';
import { View, StyleSheet } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import DispatchScreen         from '../screens/enforcer/DispatchScreen';
import PassengerReportsScreen from '../screens/enforcer/PassengerReportsScreen';
import RecordsScreen          from '../screens/enforcer/RecordsScreen';
import EnforcerProfileScreen  from '../screens/enforcer/EnforcerProfileScreen';
import MyLocationScreen       from '../screens/enforcer/MyLocationScreen';
import { fetchPassengerReports, fetchEnforcerMe } from '../api/apiService';
import { useAuth } from '../context/AuthContext';
import { useOfficerSharing } from '../utils/officerTracking';
import useLiveData from '../hooks/useLiveData';
import { publishNewReports, useNewReports } from '../hooks/reportBadge';
import { COLORS, IS_DARK, SOFT, STATUS, themed } from '../theme';
import Icon from '../components/Icon';

const Tab = createBottomTabNavigator();

function TabIcon({ icon, focused, color }) {
  return (
    <View style={tabStyles.iconWrap}>
      <View style={[tabStyles.iconTile, focused && tabStyles.iconOn]}>
        <Icon name={focused ? icon : `${icon}-outline`} size={21} color={color} />
      </View>
    </View>
  );
}

// Same bar as the passenger app: a raised pill floating above the page; the open tab is a raised tile
function TabBackground() {
  return (
    <View style={tabStyles.bg} pointerEvents="none">
      <View style={tabStyles.pill} />
    </View>
  );
}

const tabStyles = themed(() => ({
  iconWrap: { width: 46, height: 36, justifyContent: 'center', alignItems: 'center' },
  iconTile: { width: 46, height: 36, justifyContent: 'center', alignItems: 'center', borderRadius: 14 },
  iconOn:   { backgroundColor: SOFT.card, boxShadow: SOFT.raisedSm },
  bg:       { ...StyleSheet.absoluteFillObject, backgroundColor: SOFT.bg },
  pill:     { position: 'absolute', left: 14, right: 14, top: 6, bottom: 14, borderRadius: 26, backgroundColor: SOFT.card, boxShadow: SOFT.raised },
}));

export default function EnforcerTabs() {
  // Share the officer's location with the LTFRB while they're On Duty
  const { user, applyEnforcer } = useAuth();
  useOfficerSharing(user?.shift_status, () => { fetchEnforcerMe().then(applyEnforcer).catch(() => {}); });

  // Number on the Reports tab: new passenger reports nobody has looked at yet
  const live  = useLiveData(fetchPassengerReports, { interval: 30000 });
  useEffect(() => { if (live.data?.counts) publishNewReports(live.data.counts.open); }, [live.data]);
  const fresh = useNewReports();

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
        tabBarBadgeStyle:        { backgroundColor: STATUS.over.to, color: '#FFFFFF', fontFamily: 'Outfit_ExtraBold', fontWeight: '800', fontSize: 11 },
      }}
    >
      <Tab.Screen
        name="Dispatch"
        component={DispatchScreen}
        options={{
          tabBarLabel: 'Dispatch',
          tabBarIcon: ({ focused, color }) => <TabIcon icon="shield-checkmark" focused={focused} color={color} />,
        }}
      />
      <Tab.Screen
        name="PassengerReports"
        component={PassengerReportsScreen}
        options={{
          tabBarLabel: 'Reports',
          tabBarAccessibilityLabel: 'Passenger reports',
          tabBarIcon: ({ focused, color }) => <TabIcon icon="megaphone" focused={focused} color={color} />,
          tabBarBadge: fresh > 0 ? (fresh > 99 ? '99+' : fresh) : undefined,
        }}
      />
      <Tab.Screen
        name="MyLocation"
        component={MyLocationScreen}
        options={{
          tabBarLabel: 'Location',
          tabBarAccessibilityLabel: 'My location',
          tabBarIcon: ({ focused, color }) => <TabIcon icon="navigate" focused={focused} color={color} />,
        }}
      />
      <Tab.Screen
        name="Records"
        component={RecordsScreen}
        options={{
          tabBarLabel: 'Records',
          tabBarIcon: ({ focused, color }) => <TabIcon icon="document-text" focused={focused} color={color} />,
        }}
      />
      <Tab.Screen
        name="Profile"
        component={EnforcerProfileScreen}
        options={{
          tabBarLabel: 'Profile',
          tabBarIcon: ({ focused, color }) => <TabIcon icon="person" focused={focused} color={color} />,
        }}
      />
    </Tab.Navigator>
  );
}
