import { Stack } from 'expo-router';

export default function ProgramLayout() {
  return (
    <Stack screenOptions={{ headerBackButtonDisplayMode: 'minimal' }}>
      <Stack.Screen name="index" options={{ headerShown: false, title: 'Program' }} />
      <Stack.Screen name="splits/index" options={{ title: 'Choose a split' }} />
      <Stack.Screen name="splits/new" options={{ title: 'New split' }} />
      <Stack.Screen name="splits/[templateId]/index" options={{ title: 'Split' }} />
      <Stack.Screen name="splits/[templateId]/edit" options={{ title: 'Edit split' }} />
      <Stack.Screen name="splits/[templateId]/details" options={{ title: 'Split details' }} />
      <Stack.Screen name="splits/[templateId]/start" options={{ title: 'Start program' }} />
      <Stack.Screen name="[programId]/index" options={{ title: 'Program' }} />
      <Stack.Screen name="[programId]/edit" options={{ title: 'Name & notes' }} />
      <Stack.Screen name="[programId]/schedule" options={{ title: 'Schedule' }} />
      <Stack.Screen name="[programId]/duplicate" options={{ title: 'Save a copy' }} />
      <Stack.Screen name="day" options={{ title: 'Day' }} />
      <Stack.Screen name="slot" options={{ title: 'Exercise' }} />
      <Stack.Screen name="pick-exercise" options={{ title: 'Choose exercise' }} />
      <Stack.Screen name="saved" options={{ title: 'Saved copies' }} />
    </Stack>
  );
}
