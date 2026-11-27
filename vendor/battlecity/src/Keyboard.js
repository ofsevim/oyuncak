function Keyboard(eventManager) {
  this._eventManager = eventManager;
  this._events = [];
  this._listen();
  this._keys = {};
}

Keyboard.Key = {};
Keyboard.Key.SPACE = 32;
Keyboard.Key.LEFT = 37;
Keyboard.Key.UP = 38;
Keyboard.Key.RIGHT = 39;
Keyboard.Key.DOWN = 40;
Keyboard.Key.S = 83;
Keyboard.Key.SELECT = 17;
Keyboard.Key.START = 13;

Keyboard.Event = {};
Keyboard.Event.KEY_PRESSED = 'Keyboard.Event.KEY_PRESSED';
Keyboard.Event.KEY_RELEASED = 'Keyboard.Event.KEY_RELEASED';

Keyboard.prototype._listen = function () {
  var self = this;
  document.addEventListener('keydown', function (event) {
    if (self.handleKey('keydown', event.which || event.keyCode)) event.preventDefault();
  });
  document.addEventListener('keyup', function (event) {
    if (self.handleKey('keyup', event.which || event.keyCode)) event.preventDefault();
  });
};

Keyboard.prototype.handleKey = function (type, key) {
  if (Object.values(Keyboard.Key).indexOf(key) < 0) return false;
  if (type === 'keydown' && !window.oyuncakPaused && !this._keys[key]) {
    this._keys[key] = true;
    this._events.push({name: Keyboard.Event.KEY_PRESSED, key: key});
  }
  if (type === 'keyup' && this._keys[key]) {
    this._keys[key] = false;
    this._events.push({name: Keyboard.Event.KEY_RELEASED, key: key});
  }
  return true;
};

Keyboard.prototype.fireEvents = function () {
  this._events.forEach(function (event) {
    this._eventManager.fireEvent(event);
  }, this);
  this._events = [];
};
