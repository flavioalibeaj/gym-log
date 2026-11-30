import { Stack } from 'expo-router';

export default function HistoryLayout() {
  return (
    <Stack screenOptions={{ headerBackButtonDisplayMode: 'minimal' }}>
      <Stack.Screen name="index" options={{ headerShown: false, title: 'History' }} />
      <Stack.Screen name="[workoutId]" options={{ title: 'Workout' }} />
      <Stack.Screen name="programs" options={{ title: 'Programs' }} />
    </Stack>
  );
}
