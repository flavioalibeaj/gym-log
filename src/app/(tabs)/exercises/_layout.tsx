import { Stack } from 'expo-router';

export default function ExercisesLayout() {
  return (
    <Stack screenOptions={{ headerBackButtonDisplayMode: 'minimal' }}>
      <Stack.Screen name="index" options={{ headerShown: false, title: 'Exercises' }} />
      <Stack.Screen name="[id]/index" options={{ title: 'Exercise' }} />
      <Stack.Screen name="[id]/edit" options={{ title: 'Edit exercise' }} />
      <Stack.Screen name="new" options={{ title: 'New exercise' }} />
      <Stack.Screen name="archived" options={{ title: 'Archived exercises' }} />
    </Stack>
  );
}
