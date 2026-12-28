import { useRef, type ComponentProps } from 'react';
import { Pressable as NativePressable, type GestureResponderEvent } from 'react-native';
import { isTap, type Point } from '../lib/tap';

const point = ({ nativeEvent: n }: GestureResponderEvent): Point | null => (typeof n?.pageX === 'number' ? { x: n.pageX, y: n.pageY } : null);

/**
 * Pressable bawaan menghitung ketukan selama jari terangkat di atas tombol, walau sempat bergeser.
 * Di sini geseran bukan ketukan, dan warna tertekan ditunda sebentar supaya kartu tidak berkedip saat digulir (Nuril 29 Des).
 */
export function Pressable({ onPress, onTouchStart, ...rest }: ComponentProps<typeof NativePressable>) {
  const from = useRef<Point | null>(null);
  return (
    <NativePressable
      unstable_pressDelay={70}
      {...rest}
      onTouchStart={(e) => {
        from.current = point(e);
        onTouchStart?.(e);
      }}
      onPress={
        onPress
          ? (e) => {
              const start = from.current;
              from.current = null;
              if (isTap(start, point(e))) onPress(e);
            }
          : undefined
      }
    />
  );
}
