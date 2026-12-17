type PantryChangeListener = () => void;

const listeners = new Set<PantryChangeListener>();

export function subscribeToPantryChanges(listener: PantryChangeListener) {
  listeners.add(listener);

  return () => {
    listeners.delete(listener);
  };
}

export function notifyPantryChanged() {
  listeners.forEach((listener) => listener());
}
