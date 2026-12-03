export interface OrbitUser {
  id: string;
  _id?: string;
  empCode?: string;
  name: string;
  email: string;
  role: 'ADMIN' | 'EMPLOYEE' | string;
  jobTitle?: string;
  designation?: string;
  department?: string;
  location?: string;
  phoneNo?: string;
  phone?: string;
  avatar?: string | null;
  joiningDate?: string;
  privacyConsentAccepted?: boolean;
  privacyConsentAt?: string | null;
}

export interface LiveLocation {
  id?: string;
  employeeId: string;
  userId?: string;
  name: string;
  latitude: number;
  longitude: number;
  accuracy?: number | null;
  timestamp: string;
  provider?: string;
  location_type?: string;
  address?: string | null;
  batteryLevel?: number | null;
  is_checked_in?: boolean;
}

export interface FootprintPoint {
  id: string;
  employeeId: string;
  employeeName?: string;
  latitude: number;
  longitude: number;
  accuracy?: number | null;
  altitude?: number | null;
  speed?: number | null;
  timestamp: string;
  date?: string;
  provider?: string;
  trackingMethod?: string;
  validationStatus?: string;
  isMockLocation?: boolean;
  address?: string | null;
}

export interface RouteCoverage {
  expectedPings?: number;
  receivedPings?: number;
  acceptedPings?: number;
  coveragePercent?: number;
  gaps?: Array<{ start: string; end: string; durationMinutes: number; missedPings: number }>;
}

export interface DailyRouteResponse {
  employeeId: string;
  date: string;
  totalRaw: number;
  validCount: number;
  footprints: FootprintPoint[];
  allPoints?: FootprintPoint[];
  coverage?: RouteCoverage | null;
}

export interface TrackingSession {
  id: string;
  employeeId: string;
  userId: string;
  userName: string;
  employeeName: string;
  date: string;
  checkIn?: string | null;
  checkOut?: string | null;
  workingHours?: string;
  totalHours?: number;
  workingMinutes?: number;
  overtimeMinutes?: number;
  lateMinutes?: number;
  isLate?: boolean;
  isHalfDay?: boolean;
  status: string;
  workMode: string;
  work_mode?: string;
}

export interface GeoPhoto {
  id: string;
  _id?: string;
  userId: string;
  employeeId: string;
  userName: string;
  employeeName: string;
  fileUrl: string;
  filePath?: string;
  cloudinaryUrl?: string | null;
  mediaType?: string;
  latitude?: number | null;
  longitude?: number | null;
  accuracy?: number | null;
  altitude?: number | null;
  address?: string;
  capturedAt?: string;
  timestamp: string;
  date?: string;
  caption?: string;
}

export interface GeofenceZone {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  radius: number;
  isActive?: boolean;
}

export interface SystemSettings {
  config_version: number;
  punch_in_start: string;
  punch_in_end: string;
  punch_out_time: string;
  location_provider: string;
  gps_ratio_count: number;
  cellular_ratio_count: number;
  location_update_interval: string;
  grace_minutes: number;
  half_day_minutes: number;
  full_day_minutes: number;
  min_working_minutes: number;
  max_working_minutes: number;
  overtime_threshold_minutes: number;
  auto_sync_interval_seconds: number;
  allow_cross_day: boolean;
}
