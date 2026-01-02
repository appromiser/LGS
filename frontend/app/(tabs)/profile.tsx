import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Switch,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useUserStore } from '../../store/userStore';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';

export default function Profile() {
  const { user, updateUser } = useUserStore();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(user?.name || '');
  const [school, setSchool] = useState(user?.school || '');
  const [targetSchool, setTargetSchool] = useState(user?.target_school || '');

  // Notification settings
  const [notifEnabled, setNotifEnabled] = useState(
    user?.notification_settings?.enabled ?? true
  );
  const [startHour, setStartHour] = useState(
    user?.notification_settings?.start_hour?.toString() || '17'
  );
  const [endHour, setEndHour] = useState(
    user?.notification_settings?.end_hour?.toString() || '20'
  );
  const [weekdaysOnly, setWeekdaysOnly] = useState(
    user?.notification_settings?.weekdays_only ?? false
  );

  const handleSave = async () => {
    try {
      await updateUser({
        name,
        school,
        target_school: targetSchool,
        notification_settings: {
          enabled: notifEnabled,
          start_hour: parseInt(startHour) || 17,
          end_hour: parseInt(endHour) || 20,
          frequency: 1,
          weekdays_only: weekdaysOnly,
        },
      });
      setEditing(false);
      Alert.alert('Başarılı', 'Profil güncellendi');
    } catch (error) {
      Alert.alert('Hata', 'Profil güncellenemedi');
    }
  };

  const handleLogout = async () => {
    Alert.alert(
      'Çıkış',
      'Oturumu kapatmak istediğinizden emin misiniz?',
      [
        { text: 'İptal', style: 'cancel' },
        {
          text: 'Çıkış Yap',
          style: 'destructive',
          onPress: async () => {
            await AsyncStorage.removeItem('userId');
            router.replace('/onboarding');
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.header}>
          <Text style={styles.title}>Profil</Text>
          <TouchableOpacity
            onPress={() => (editing ? handleSave() : setEditing(true))}
            style={styles.editButton}
          >
            <Ionicons
              name={editing ? 'checkmark' : 'pencil'}
              size={22}
              color="#2196F3"
            />
            <Text style={styles.editButtonText}>
              {editing ? 'Kaydet' : 'Düzenle'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Profile Info */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Kişisel Bilgiler</Text>
          <View style={styles.card}>
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Ad</Text>
              {editing ? (
                <TextInput
                  style={styles.input}
                  value={name}
                  onChangeText={setName}
                  placeholder="Adınız"
                />
              ) : (
                <Text style={styles.inputValue}>{user?.name || '-'}</Text>
              )}
            </View>
            <View style={styles.divider} />
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Okul</Text>
              {editing ? (
                <TextInput
                  style={styles.input}
                  value={school}
                  onChangeText={setSchool}
                  placeholder="Okulunuz"
                />
              ) : (
                <Text style={styles.inputValue}>{user?.school || '-'}</Text>
              )}
            </View>
            <View style={styles.divider} />
            <View style={styles.inputGroup}>
              <Text style={styles.inputLabel}>Hedef Lise</Text>
              {editing ? (
                <TextInput
                  style={styles.input}
                  value={targetSchool}
                  onChangeText={setTargetSchool}
                  placeholder="Hedef liseniz"
                />
              ) : (
                <Text style={styles.inputValue}>{user?.target_school || '-'}</Text>
              )}
            </View>
          </View>
        </View>

        {/* Notification Settings */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Bildirim Ayarları</Text>
          <View style={styles.card}>
            <View style={styles.switchRow}>
              <View>
                <Text style={styles.switchLabel}>Bildirimler</Text>
                <Text style={styles.switchDescription}>
                  Günlük hatırlatıcılar al
                </Text>
              </View>
              <Switch
                value={notifEnabled}
                onValueChange={setNotifEnabled}
                disabled={!editing}
                trackColor={{ false: '#e0e0e0', true: '#90CAF9' }}
                thumbColor={notifEnabled ? '#2196F3' : '#f4f3f4'}
              />
            </View>

            {notifEnabled && (
              <>
                <View style={styles.divider} />
                <View style={styles.timeRow}>
                  <Text style={styles.timeLabel}>Bildirim Saatleri</Text>
                  <View style={styles.timeInputs}>
                    {editing ? (
                      <>
                        <TextInput
                          style={styles.timeInput}
                          value={startHour}
                          onChangeText={setStartHour}
                          keyboardType="number-pad"
                          maxLength={2}
                        />
                        <Text style={styles.timeSeparator}>-</Text>
                        <TextInput
                          style={styles.timeInput}
                          value={endHour}
                          onChangeText={setEndHour}
                          keyboardType="number-pad"
                          maxLength={2}
                        />
                      </>
                    ) : (
                      <Text style={styles.timeValue}>
                        {startHour}:00 - {endHour}:00
                      </Text>
                    )}
                  </View>
                </View>
                <View style={styles.divider} />
                <View style={styles.switchRow}>
                  <View>
                    <Text style={styles.switchLabel}>Sadece Hafta İçi</Text>
                    <Text style={styles.switchDescription}>
                      Hafta sonu bildirim alma
                    </Text>
                  </View>
                  <Switch
                    value={weekdaysOnly}
                    onValueChange={setWeekdaysOnly}
                    disabled={!editing}
                    trackColor={{ false: '#e0e0e0', true: '#90CAF9' }}
                    thumbColor={weekdaysOnly ? '#2196F3' : '#f4f3f4'}
                  />
                </View>
              </>
            )}
          </View>
        </View>

        {/* Goals */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Hedefler</Text>
          <View style={styles.card}>
            <View style={styles.goalRow}>
              <Ionicons name="help-circle" size={24} color="#2196F3" />
              <View style={styles.goalInfo}>
                <Text style={styles.goalLabel}>Günlük Soru Hedefi</Text>
                <Text style={styles.goalValue}>{user?.daily_question_goal || 50} soru</Text>
              </View>
            </View>
            <View style={styles.divider} />
            <View style={styles.goalRow}>
              <Ionicons name="document-text" size={24} color="#4CAF50" />
              <View style={styles.goalInfo}>
                <Text style={styles.goalLabel}>Haftalık Deneme Hedefi</Text>
                <Text style={styles.goalValue}>{user?.weekly_exam_goal || 2} deneme</Text>
              </View>
            </View>
          </View>
        </View>

        {/* Logout */}
        <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
          <Ionicons name="log-out-outline" size={22} color="#F44336" />
          <Text style={styles.logoutText}>Oturumu Kapat</Text>
        </TouchableOpacity>

        {/* Version */}
        <Text style={styles.version}>LGS Hazırlık v1.0.0</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 32,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    color: '#333',
  },
  editButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: '#E3F2FD',
    borderRadius: 20,
  },
  editButtonText: {
    color: '#2196F3',
    fontWeight: '600',
    fontSize: 14,
  },
  section: {
    marginBottom: 24,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#666',
    marginBottom: 10,
    marginLeft: 4,
  },
  card: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
  },
  inputGroup: {
    paddingVertical: 8,
  },
  inputLabel: {
    fontSize: 12,
    color: '#999',
    marginBottom: 4,
  },
  input: {
    fontSize: 16,
    color: '#333',
    padding: 0,
  },
  inputValue: {
    fontSize: 16,
    color: '#333',
  },
  divider: {
    height: 1,
    backgroundColor: '#f0f0f0',
    marginVertical: 8,
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
  },
  switchLabel: {
    fontSize: 15,
    color: '#333',
    fontWeight: '500',
  },
  switchDescription: {
    fontSize: 12,
    color: '#999',
    marginTop: 2,
  },
  timeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 8,
  },
  timeLabel: {
    fontSize: 15,
    color: '#333',
  },
  timeInputs: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  timeInput: {
    width: 40,
    height: 36,
    backgroundColor: '#f5f5f5',
    borderRadius: 8,
    textAlign: 'center',
    fontSize: 16,
  },
  timeSeparator: {
    marginHorizontal: 8,
    color: '#666',
  },
  timeValue: {
    fontSize: 15,
    color: '#666',
  },
  goalRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    gap: 12,
  },
  goalInfo: {
    flex: 1,
  },
  goalLabel: {
    fontSize: 15,
    color: '#333',
  },
  goalValue: {
    fontSize: 13,
    color: '#666',
    marginTop: 2,
  },
  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#fff',
    padding: 16,
    borderRadius: 12,
    marginBottom: 20,
  },
  logoutText: {
    fontSize: 16,
    color: '#F44336',
    fontWeight: '600',
  },
  version: {
    textAlign: 'center',
    color: '#ccc',
    fontSize: 12,
  },
});
