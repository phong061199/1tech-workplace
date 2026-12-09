import { AttendanceLocationConfig } from '../types';

export const DEFAULT_OFFICE_LOCATION: AttendanceLocationConfig = {
  name: 'Văn phòng Trụ sở chính 1Tech',
  address: 'Tầng 8, Tòa nhà Diamond Flower, Hoàng Đạo Thúy, Cầu Giấy, Hà Nội',
  latitude: 21.028511,
  longitude: 105.854167,
  radiusMeters: 2, // Chỉ cho phép chấm công trong bán kính 2 mét
  enabled: true,
};

/**
 * Tính khoảng cách cung lớn (Haversine formula) giữa 2 tọa độ GPS tính bằng mét.
 */
export function calculateGpsDistanceMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  if (lat1 === lat2 && lon1 === lon2) return 0;
  const R = 6371000; // Bán kính trái đất tính bằng mét
  const phi1 = (lat1 * Math.PI) / 180;
  const phi2 = (lat2 * Math.PI) / 180;
  const deltaPhi = ((lat2 - lat1) * Math.PI) / 180;
  const deltaLambda = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  const distance = R * c;
  return Math.round(distance * 10) / 10; // Làm tròn 1 chữ số thập phân (vd: 1.4m)
}

/**
 * Lấy tọa độ GPS chính xác cao của thiết bị hiện tại
 */
export function getCurrentGpsPosition(timeoutMs = 10000): Promise<{
  latitude: number;
  longitude: number;
  accuracy: number;
}> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Trình duyệt hoặc thiết bị của bạn không hỗ trợ định vị GPS (Geolocation).'));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: Math.round(pos.coords.accuracy * 10) / 10,
        });
      },
      (err) => {
        let msg = 'Không thể lấy tọa độ GPS.';
        if (err.code === err.PERMISSION_DENIED) {
          msg = 'Bạn đã từ chối quyền truy cập vị trí. Vui lòng cho phép quyền Vị trí (GPS) trên trình duyệt/điện thoại để chấm công.';
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          msg = 'Tín hiệu GPS không khả dụng hoặc thiết bị đang tắt vị trí.';
        } else if (err.code === err.TIMEOUT) {
          msg = 'Hết thời gian chờ nhận tín hiệu định vị GPS. Vui lòng thử lại ngoài trời hoặc gần cửa sổ.';
        }
        reject(new Error(msg));
      },
      {
        enableHighAccuracy: true,
        timeout: timeoutMs,
        maximumAge: 0,
      }
    );
  });
}

/**
 * Định dạng hiển thị tọa độ GPS đẹp
 */
export function formatGpsCoords(lat?: number, lng?: number): string {
  if (lat === undefined || lng === undefined) return 'Chưa có tọa độ';
  const latDir = lat >= 0 ? 'N' : 'S';
  const lngDir = lng >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(6)}° ${latDir}, ${Math.abs(lng).toFixed(6)}° ${lngDir}`;
}
