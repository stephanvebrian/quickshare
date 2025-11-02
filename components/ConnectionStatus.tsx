'use client';

interface ConnectionStatusProps {
  roomId: string;
  isHost?: boolean; // Optional, not used but kept for backward compatibility
  isConnected: boolean;
  onLeave: () => void;
}

export function ConnectionStatus({ roomId, isConnected, onLeave }: ConnectionStatusProps) {
  const copyRoomId = () => {
    navigator.clipboard.writeText(roomId);
    // You could add a toast notification here
    alert('Room code copied to clipboard!');
  };

  return (
    <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl p-6 mb-6">
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <div
              className={`w-3 h-3 rounded-full ${isConnected ? 'bg-green-500 animate-pulse' : 'bg-yellow-500'
                }`}
            />
            <span className="text-sm font-medium text-gray-700 dark:text-gray-300">
              {isConnected ? 'Connected' : 'Waiting for peer...'}
            </span>
          </div>

          <div className="h-6 w-px bg-gray-300 dark:bg-gray-600" />

          <div>
            <span className="text-sm text-gray-500 dark:text-gray-400 mr-2">Room:</span>
            <button
              onClick={copyRoomId}
              className="text-lg font-bold text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 dark:hover:text-indigo-300 transition-colors"
              title="Click to copy"
            >
              {roomId}
            </button>
          </div>
        </div>

        <button
          onClick={onLeave}
          className="bg-red-500 hover:bg-red-600 text-white font-semibold py-2 px-4 rounded-lg transition-colors duration-200"
        >
          Leave Room
        </button>
      </div>

      {!isConnected && (
        <div className="mt-4 bg-blue-50 dark:bg-gray-700 rounded-lg p-4 border border-blue-200 dark:border-gray-600">
          <p className="text-sm text-gray-700 dark:text-gray-300">
            <strong>Share this room code</strong> with others to connect.
            Everyone in the room can share files with each other directly.
          </p>
        </div>
      )}
    </div>
  );
}
