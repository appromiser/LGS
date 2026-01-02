import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

interface TimerProps {
  timeRemaining: number;
  onTimeUpdate: (time: number) => void;
  onTimeUp: () => void;
  isPaused?: boolean;
}

export default function Timer({ timeRemaining, onTimeUpdate, onTimeUp, isPaused = false }: TimerProps) {
  const intervalRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (isPaused) {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
      return;
    }

    intervalRef.current = setInterval(() => {
      if (timeRemaining <= 1) {
        if (intervalRef.current) {
          clearInterval(intervalRef.current);
        }
        onTimeUp();
      } else {
        onTimeUpdate(timeRemaining - 1);
      }
    }, 1000);

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, [timeRemaining, isPaused]);

  const minutes = Math.floor(timeRemaining / 60);
  const seconds = timeRemaining % 60;

  const isLowTime = timeRemaining < 300; // Less than 5 minutes
  const isCritical = timeRemaining < 60; // Less than 1 minute

  return (
    <View style={[
      styles.container,
      isLowTime && styles.lowTime,
      isCritical && styles.critical,
    ]}>
      <Ionicons 
        name="time-outline" 
        size={20} 
        color={isCritical ? '#fff' : isLowTime ? '#F44336' : '#333'} 
      />
      <Text style={[
        styles.text,
        isLowTime && styles.lowTimeText,
        isCritical && styles.criticalText,
      ]}>
        {String(minutes).padStart(2, '0')}:{String(seconds).padStart(2, '0')}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f0f0f0',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 20,
    gap: 6,
  },
  lowTime: {
    backgroundColor: '#FFEBEE',
  },
  critical: {
    backgroundColor: '#F44336',
  },
  text: {
    fontSize: 18,
    fontWeight: '700',
    color: '#333',
  },
  lowTimeText: {
    color: '#F44336',
  },
  criticalText: {
    color: '#fff',
  },
});
