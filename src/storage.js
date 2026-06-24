// localStorage-based storage API to replace window.storage
// Falls back to in-memory storage if localStorage is unavailable

const memoryStore = {};

const isLocalStorageAvailable = () => {
  try {
    const test = '__storage_test__';
    localStorage.setItem(test, test);
    localStorage.removeItem(test);
    return true;
  } catch {
    return false;
  }
};

const storage = {
  async get(key) {
    if (isLocalStorageAvailable()) {
      const value = localStorage.getItem(key);
      return value;
    }
    return memoryStore[key] || null;
  },

  async set(key, value) {
    if (isLocalStorageAvailable()) {
      localStorage.setItem(key, value);
    } else {
      memoryStore[key] = value;
    }
  },

  async remove(key) {
    if (isLocalStorageAvailable()) {
      localStorage.removeItem(key);
    } else {
      delete memoryStore[key];
    }
  },

  async clear() {
    if (isLocalStorageAvailable()) {
      localStorage.clear();
    } else {
      Object.keys(memoryStore).forEach(key => delete memoryStore[key]);
    }
  }
};

// Make it available globally for the existing apps
window.storage = storage;

export default storage;
