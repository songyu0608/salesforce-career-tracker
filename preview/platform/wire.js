/** @wire에 쓸 수 있는 최소한의 어댑터. refreshAll을 부르면 연결된 컴포넌트에 값을 다시 보낸다. */
const connected = new Set();

export function createAdapter(read) {
    return class {
        constructor(callback) {
            this.callback = callback;
            callback({ data: undefined, error: undefined });
        }
        connect() {
            connected.add(this);
        }
        disconnect() {
            connected.delete(this);
        }
        update(config) {
            this.config = config;
            this.emit();
        }
        emit() {
            this.callback({ data: read(this.config), error: undefined });
        }
    };
}

export function refreshAll() {
    connected.forEach((adapter) => adapter.emit());
}
