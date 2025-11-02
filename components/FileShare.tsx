'use client';

import { useState, useEffect, useRef, useCallback } from 'react';

interface FileShareProps {
  roomId: string;
  peerId: string;
  onConnectionChange: (connected: boolean) => void;
  onPeerListChange?: (peers: string[]) => void;
}

interface FileMetadata {
  name: string;
  size: number;
  type: string;
}

interface FileOffer {
  id: string;
  fromPeer: string;
  metadata: FileMetadata;
  timestamp: number;
  status?: 'pending' | 'accepted' | 'rejected';
}

interface FileTransfer {
  metadata: FileMetadata;
  progress: number;
  status: 'sending' | 'receiving' | 'completed' | 'error';
}

const ICE_SERVERS = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
  ],
};

const CHUNK_SIZE = 16384; // 16KB chunks

export function FileShare({ roomId, peerId, onConnectionChange, onPeerListChange }: FileShareProps) {
  const [peerConnection, setPeerConnection] = useState<RTCPeerConnection | null>(null);
  const [dataChannel, setDataChannel] = useState<RTCDataChannel | null>(null);
  const [transfers, setTransfers] = useState<FileTransfer[]>([]);
  const [fileOffers, setFileOffers] = useState<FileOffer[]>([]);
  const [myOffers, setMyOffers] = useState<FileOffer[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const acceptedOffersRef = useRef<Set<string>>(new Set());

  const wsRef = useRef<WebSocket | null>(null);
  // Lifecycle guards to prevent duplicate connections and Strict Mode loops
  const mountedRef = useRef(false);
  const isClosingRef = useRef(false);
  const reconnectTimerRef = useRef<number | undefined>(undefined);
  const keepaliveTimerRef = useRef<number | undefined>(undefined);
  const initialConnectTimerRef = useRef<number | undefined>(undefined);
  const connectingRef = useRef(false);
  const firstConnectAtRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const receivedBuffersRef = useRef<ArrayBuffer[]>([]);
  const receivedSizeRef = useRef(0);
  const currentFileMetadataRef = useRef<(FileMetadata & { offerId?: string }) | null>(null);
  const pcRef = useRef<RTCPeerConnection | null>(null);
  const pendingIceCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const makingOfferRef = useRef(false);
  const ignoreOfferRef = useRef(false);
  // Use peerId/roomId comparison to determine who is "polite" in negotiation
  // This ensures one peer consistently acts as the "polite" negotiator
  // Use case-insensitive comparison to avoid issues with uppercase/lowercase
  const isPolite = peerId.toLowerCase() < roomId.toLowerCase();

  console.log(`Peer ${peerId} in room ${roomId} - isPolite: ${isPolite}`);

  // Initialize WebSocket connection for signaling (with keepalive + reconnect)
  useEffect(() => {
    mountedRef.current = true;
    isClosingRef.current = false;
    let reconnectAttempts = 0;

    const clearTimers = () => {
      if (keepaliveTimerRef.current) {
        clearInterval(keepaliveTimerRef.current);
        keepaliveTimerRef.current = undefined;
      }
      if (reconnectTimerRef.current) {
        clearTimeout(reconnectTimerRef.current);
        reconnectTimerRef.current = undefined;
      }
    };

    const connect = () => {
      // Avoid duplicate connects
      if (!mountedRef.current || connectingRef.current) return;
      if (wsRef.current && (wsRef.current.readyState === WebSocket.OPEN || wsRef.current.readyState === WebSocket.CONNECTING)) {
        return;
      }
      connectingRef.current = true;

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const ws = new WebSocket(`${protocol}//${window.location.host}/ws/signaling?roomId=${roomId}&peerId=${peerId}`);
      wsRef.current = ws;
      firstConnectAtRef.current = Date.now();

      ws.onopen = () => {
        // If component unmounted or closing flow started while connecting, close immediately after open
        if (!mountedRef.current || isClosingRef.current) {
          connectingRef.current = false;
          try { ws.close(1000, 'cleanup during remount'); } catch { }
          return;
        }
        console.log('WebSocket connected');
        reconnectAttempts = 0;
        connectingRef.current = false;

        // Announce presence so other peer knows we're here
        try {
          ws.send(JSON.stringify({ type: 'hello', roomId, peerId }));
          console.log('Sent hello message, isPolite:', isPolite);
        } catch (e) {
          console.error('Failed to send hello:', e);
        }

        // Polite peer initiates offer if no negotiation has started within 2 seconds
        if (isPolite) {
          setTimeout(() => {
            console.log('Timeout check - signalingState:', pcRef.current?.signalingState, 'ws state:', wsRef.current?.readyState);
            if (pcRef.current?.signalingState === 'stable' && wsRef.current?.readyState === WebSocket.OPEN) {
              console.log('Polite peer initiating offer (timeout)');
              createAndSendOffer();
            } else {
              console.log('Skipping timeout offer - not in correct state');
            }
          }, 2000);
        } else {
          console.log('Impolite peer - not setting timeout for offer');
        }

        // start keepalive pings every 25s
        keepaliveTimerRef.current = window.setInterval(() => {
          if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
            wsRef.current.send(JSON.stringify({ type: 'ping', t: Date.now() }));
          }
        }, 25000);
      };

      ws.onmessage = async (event) => {
        const data = JSON.parse(event.data);
        console.log('WS message received:', data.type);
        if (data.type === 'offer') {
          await handleOffer(data.offer);
        } else if (data.type === 'answer') {
          await handleAnswer(data.answer);
        } else if (data.type === 'ice-candidate') {
          await handleIceCandidate(data.candidate);
        } else if (data.type === 'peer-list') {
          console.log('Received peer list:', data.peers);
          if (onPeerListChange) {
            onPeerListChange(data.peers);
          }
        } else if (data.type === 'hello') {
          console.log('Received hello from peer, isPolite:', isPolite, 'signalingState:', pcRef.current?.signalingState);
          // The polite peer should initiate the offer to avoid collisions
          if (isPolite && pcRef.current?.signalingState === 'stable') {
            console.log('Polite peer initiating offer after hello');
            setTimeout(() => createAndSendOffer(), 500);
          } else {
            console.log('Not initiating offer (isPolite:', isPolite, 'signalingState:', pcRef.current?.signalingState, ')');
          }
        }
      };

      ws.onerror = (error) => {
        console.error('WebSocket error:', error);
      };

      ws.onclose = (event) => {
        console.log(`WebSocket disconnected (code=${event.code}, reason="${event.reason}")`);
        connectingRef.current = false;
        clearTimers();

        // Don't reconnect if component is unmounted or we're intentionally closing
        if (!mountedRef.current || isClosingRef.current) return;

        // In React Strict Mode dev, the first mount is immediately unmounted.
        // If the socket closes very quickly (< 2s since open) with abnormal code, ignore one reconnect attempt.
        const now = Date.now();
        const firstAt = firstConnectAtRef.current;
        const closedTooSoon = firstAt && (now - firstAt) < 2000;

        if (event.code !== 1000 && event.code !== 1001) {
          if (closedTooSoon) {
            // Skip this reconnect attempt to avoid Strict Mode loop
            return;
          }
          const timeout = Math.min(1000 * 2 ** reconnectAttempts, 10000);
          reconnectAttempts += 1;
          reconnectTimerRef.current = window.setTimeout(connect, timeout);
        }
      };
    };

    // In dev (Strict Mode), the first mount often unmounts immediately.
    // Delay initial connect slightly to avoid establishing a socket we'll instantly close.
    initialConnectTimerRef.current = window.setTimeout(connect, 200);

    return () => {
      mountedRef.current = false;
      isClosingRef.current = true;
      clearTimers();
      if (initialConnectTimerRef.current) {
        clearTimeout(initialConnectTimerRef.current);
        initialConnectTimerRef.current = undefined;
      }
      const ws = wsRef.current;
      if (ws) {
        // Detach handlers to minimize side-effects from a late-opening socket
        try {
          ws.onmessage = null;
          ws.onerror = null;
          ws.onclose = null;
        } catch { }

        if (ws.readyState === WebSocket.OPEN) {
          try { ws.close(1000, 'client navigate/cleanup'); } catch { }
        } else if (ws.readyState === WebSocket.CONNECTING) {
          // Defer closing until it opens to avoid "closed before established" warning
          try {
            ws.onopen = () => { try { ws.close(1000, 'cleanup deferred'); } catch { } };
          } catch { }
        }
      }
      connectingRef.current = false;
      wsRef.current = null;
    };
  }, [roomId, peerId]);

  // Helper to create and send offer (both peers can do this)
  const createAndSendOffer = useCallback(async () => {
    const pc = pcRef.current;
    if (!pc) return;

    try {
      makingOfferRef.current = true;
      console.log('Creating offer...');
      const offer = await pc.createOffer();
      if (pc.signalingState !== 'stable') {
        console.log('Signaling state changed during offer creation, aborting');
        return;
      }
      await pc.setLocalDescription(offer);
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        console.log('Sending offer via WebSocket');
        wsRef.current.send(JSON.stringify({ type: 'offer', offer, roomId, peerId }));
      }
    } catch (e) {
      console.error('Failed to create/send offer:', e);
    } finally {
      makingOfferRef.current = false;
    }
  }, [roomId, peerId]);

  // Handler for incoming offer - uses "perfect negotiation" pattern
  const handleOffer = useCallback(async (offer: RTCSessionDescriptionInit) => {
    const pc = pcRef.current;
    if (!pc) {
      console.error('No peer connection when handling offer');
      return;
    }
    try {
      console.log('Received offer, polite:', isPolite, 'makingOffer:', makingOfferRef.current);

      const offerCollision = pc.signalingState !== 'stable' || makingOfferRef.current;
      ignoreOfferRef.current = !isPolite && offerCollision;

      if (ignoreOfferRef.current) {
        console.log('Ignoring offer (collision, not polite)');
        return;
      }

      await pc.setRemoteDescription(new RTCSessionDescription(offer));
      const answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      console.log('Sending answer');
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'answer', answer, roomId, peerId }));
      }
      // Flush pending ICE candidates
      if (pendingIceCandidatesRef.current.length) {
        console.log('Flushing', pendingIceCandidatesRef.current.length, 'pending ICE candidates');
        for (const c of pendingIceCandidatesRef.current) {
          try { await pc.addIceCandidate(new RTCIceCandidate(c)); } catch (e) { console.error('Error adding queued ICE:', e); }
        }
        pendingIceCandidatesRef.current = [];
      }
    } catch (e) {
      console.error('Error handling offer:', e);
    }
  }, [roomId, peerId, isPolite]);

  // Handler for incoming answer
  const handleAnswer = useCallback(async (answer: RTCSessionDescriptionInit) => {
    const pc = pcRef.current;
    if (!pc) {
      console.error('No peer connection when handling answer');
      return;
    }
    try {
      console.log('Received answer, setting remote description');
      await pc.setRemoteDescription(new RTCSessionDescription(answer));
      // Flush pending ICE candidates
      if (pendingIceCandidatesRef.current.length) {
        console.log('Flushing', pendingIceCandidatesRef.current.length, 'pending ICE candidates');
        for (const c of pendingIceCandidatesRef.current) {
          try { await pc.addIceCandidate(new RTCIceCandidate(c)); } catch (e) { console.error('Error adding queued ICE:', e); }
        }
        pendingIceCandidatesRef.current = [];
      }
    } catch (e) {
      console.error('Error handling answer:', e);
    }
  }, []);

  // Handler for incoming ICE candidate
  const handleIceCandidate = useCallback(async (candidate: RTCIceCandidateInit) => {
    const pc = pcRef.current;
    if (!pc) return;
    try {
      if (!pc.remoteDescription || !pc.remoteDescription.type) {
        // Queue until remote description is set
        pendingIceCandidatesRef.current.push(candidate);
        console.log('Queued ICE candidate (no remote description yet)');
      } else {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
        console.log('Added ICE candidate');
      }
    } catch (e) {
      console.error('Error adding ICE candidate:', e);
    }
  }, []);

  // Initialize peer connection
  useEffect(() => {
    console.log('Initializing peer connection for peerId:', peerId);
    const pc = new RTCPeerConnection(ICE_SERVERS);
    setPeerConnection(pc);
    pcRef.current = pc;

    pc.onicecandidate = (event) => {
      if (event.candidate && wsRef.current?.readyState === WebSocket.OPEN) {
        console.log('Sending ICE candidate');
        wsRef.current.send(JSON.stringify({
          type: 'ice-candidate',
          candidate: event.candidate,
          roomId,
          peerId,
        }));
      }
    };

    pc.onconnectionstatechange = () => {
      console.log('Connection state:', pc.connectionState);
      onConnectionChange(pc.connectionState === 'connected');
    };

    pc.oniceconnectionstatechange = () => {
      console.log('ICE connection state:', pc.iceConnectionState);
    };

    pc.onicegatheringstatechange = () => {
      console.log('ICE gathering state:', pc.iceGatheringState);
    };

    pc.onnegotiationneeded = async () => {
      try {
        console.log('Negotiation needed, checking WebSocket state:', wsRef.current?.readyState);
        // Only proceed if WebSocket is connected
        if (wsRef.current?.readyState === WebSocket.OPEN) {
          await createAndSendOffer();
        } else {
          console.log('WebSocket not ready yet, deferring negotiation');
        }
      } catch (e) {
        console.error('Negotiation failed:', e);
      }
    };

    // Both peers create their own data channel for sending
    console.log('Creating data channel for sending');
    const channel = pc.createDataChannel('fileTransfer');
    setupDataChannel(channel);
    setDataChannel(channel);

    // Also listen for incoming data channel from the other peer
    pc.ondatachannel = (event) => {
      console.log('Received data channel from peer');
      const incomingChannel = event.channel;
      setupDataChannel(incomingChannel);
      // Use the incoming channel if we don't have one yet, or if it opens first
      if (!dataChannel || dataChannel.readyState !== 'open') {
        setDataChannel(incomingChannel);
      }
    };

    return () => {
      pc.close();
      if (pcRef.current === pc) pcRef.current = null;
    };
  }, [roomId, peerId, createAndSendOffer]);

  const setupDataChannel = (channel: RTCDataChannel) => {
    channel.binaryType = 'arraybuffer';

    channel.onopen = () => {
      console.log('Data channel opened, readyState:', channel.readyState);
      // Force React to re-render by updating the state
      setDataChannel(channel);
    };

    channel.onclose = () => {
      console.log('Data channel closed');
      setDataChannel(null);
    };

    channel.onerror = (error) => {
      console.error('Data channel error:', error);
    };

    // Also listen for state changes to ensure UI updates
    const checkState = () => {
      console.log('Data channel state changed:', channel.readyState);
      if (channel.readyState === 'open') {
        setDataChannel(channel);
      }
    };

    // Some browsers might not fire onopen reliably, so also check periodically
    const stateCheckInterval = setInterval(() => {
      if (channel.readyState === 'open') {
        console.log('Data channel is open (via interval check)');
        setDataChannel(channel);
        clearInterval(stateCheckInterval);
      } else if (channel.readyState === 'closed' || channel.readyState === 'closing') {
        clearInterval(stateCheckInterval);
      }
    }, 100);

    // Clean up interval after 10 seconds
    setTimeout(() => clearInterval(stateCheckInterval), 10000);

    channel.onmessage = (event) => {
      if (typeof event.data === 'string') {
        const message = JSON.parse(event.data);

        if (message.type === 'file-offer') {
          // Received a file offer - add to available files
          const offer: FileOffer = {
            id: message.offerId,
            fromPeer: message.fromPeer,
            metadata: message.metadata,
            timestamp: Date.now(),
          };

          setFileOffers((prev) => [...prev, offer]);
          console.log('Received file offer:', offer);

        } else if (message.type === 'file-accept') {
          // Peer accepted our file offer
          console.log('Peer accepted file offer:', message.offerId);

          // Update my offers list to show accepted status
          setMyOffers((prev) =>
            prev.map((offer) =>
              offer.id === message.offerId
                ? { ...offer, status: 'accepted' as const }
                : offer
            )
          );

          // Trigger the actual file sending
          const sendFunc = (window as any)[`pendingFile_${message.offerId}`];
          if (sendFunc) {
            sendFunc();
            delete (window as any)[`pendingFile_${message.offerId}`];
          }

        } else if (message.type === 'file-reject') {
          // Peer rejected our file offer
          console.log('Peer rejected file offer:', message.offerId);

          // Update my offers list to show rejected status
          setMyOffers((prev) =>
            prev.map((offer) =>
              offer.id === message.offerId
                ? { ...offer, status: 'rejected' as const }
                : offer
            )
          );

        } else if (message.type === 'file-metadata') {
          // Only process if we accepted this file
          const offerId = message.offerId;
          if (!acceptedOffersRef.current.has(offerId)) {
            console.log('Ignoring file-metadata for non-accepted offer:', offerId);
            return;
          }

          currentFileMetadataRef.current = { ...message.metadata, offerId };
          receivedBuffersRef.current = [];
          receivedSizeRef.current = 0;

          setTransfers((prev) => [
            ...prev,
            {
              metadata: message.metadata,
              progress: 0,
              status: 'receiving',
            },
          ]);

        } else if (message.type === 'file-end') {
          const blob = new Blob(receivedBuffersRef.current, {
            type: currentFileMetadataRef.current?.type,
          });

          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = currentFileMetadataRef.current?.name || 'download';
          a.click();
          URL.revokeObjectURL(url);

          setTransfers((prev) =>
            prev.map((t) =>
              t.metadata.name === currentFileMetadataRef.current?.name
                ? { ...t, progress: 100, status: 'completed' }
                : t
            )
          );

          // Clean up accepted offer
          if (currentFileMetadataRef.current?.offerId) {
            acceptedOffersRef.current.delete(currentFileMetadataRef.current.offerId);
          }

          receivedBuffersRef.current = [];
          receivedSizeRef.current = 0;
          currentFileMetadataRef.current = null;
        }
      } else {
        // Receiving file chunk
        receivedBuffersRef.current.push(event.data);
        receivedSizeRef.current += event.data.byteLength;

        if (currentFileMetadataRef.current) {
          const progress = (receivedSizeRef.current / currentFileMetadataRef.current.size) * 100;

          setTransfers((prev) =>
            prev.map((t) =>
              t.metadata.name === currentFileMetadataRef.current?.name
                ? { ...t, progress }
                : t
            )
          );
        }
      }
    };
  };

  const sendFile = async (file: File) => {
    if (!dataChannel || dataChannel.readyState !== 'open') {
      alert('Connection not ready. Please wait for the peer to connect.');
      return;
    }

    const metadata: FileMetadata = {
      name: file.name,
      size: file.size,
      type: file.type,
    };

    const offerId = `${peerId}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;

    // Add to my offers list
    const offer: FileOffer = {
      id: offerId,
      fromPeer: peerId,
      metadata,
      timestamp: Date.now(),
      status: 'pending',
    };
    setMyOffers((prev) => [...prev, offer]);

    // Send file offer to peer
    dataChannel.send(JSON.stringify({
      type: 'file-offer',
      offerId,
      fromPeer: peerId,
      metadata,
    }));

    console.log('Sent file offer:', offerId);

    // Wait for acceptance - we'll send the actual file when peer accepts
    // Store file reference for later sending
    const fileRef = { file, metadata, offerId };

    // Listen for acceptance
    const sendActualFile = () => {
      setTransfers((prev) => [
        ...prev,
        {
          metadata,
          progress: 0,
          status: 'sending',
        },
      ]);

      // Send metadata again to start transfer
      dataChannel.send(JSON.stringify({
        type: 'file-metadata',
        offerId,
        metadata,
      }));

      // Send file in chunks
      const reader = new FileReader();
      let offset = 0;

      const readSlice = () => {
        const slice = file.slice(offset, offset + CHUNK_SIZE);
        reader.readAsArrayBuffer(slice);
      };

      reader.onload = (e) => {
        if (e.target?.result) {
          dataChannel.send(e.target.result as ArrayBuffer);
          offset += (e.target.result as ArrayBuffer).byteLength;

          const progress = (offset / file.size) * 100;
          setTransfers((prev) =>
            prev.map((t) =>
              t.metadata.name === metadata.name ? { ...t, progress } : t
            )
          );

          if (offset < file.size) {
            readSlice();
          } else {
            // Send end signal
            dataChannel.send(JSON.stringify({ type: 'file-end' }));

            setTransfers((prev) =>
              prev.map((t) =>
                t.metadata.name === metadata.name
                  ? { ...t, progress: 100, status: 'completed' }
                  : t
              )
            );

            // Remove from my offers after completed
            setTimeout(() => {
              setMyOffers((prev) => prev.filter((o) => o.id !== offerId));
            }, 3000); // Remove after 3 seconds
          }
        }
      };

      readSlice();
    };

    // Store the send function to be called when peer accepts
    (window as any)[`pendingFile_${offerId}`] = sendActualFile;
  };

  const handleFileSelect = (files: FileList | null) => {
    if (files && files.length > 0) {
      Array.from(files).forEach((file) => sendFile(file));
    }
  };

  const acceptFileOffer = (offer: FileOffer) => {
    if (!dataChannel || dataChannel.readyState !== 'open') {
      alert('Connection not ready.');
      return;
    }

    // Mark this offer as accepted
    acceptedOffersRef.current.add(offer.id);

    // Send acceptance to peer
    dataChannel.send(JSON.stringify({
      type: 'file-accept',
      offerId: offer.id,
    }));

    // Remove from offers list
    setFileOffers((prev) => prev.filter((o) => o.id !== offer.id));

    console.log('Accepted file offer:', offer.id);
  };

  const rejectFileOffer = (offer: FileOffer) => {
    if (!dataChannel || dataChannel.readyState !== 'open') {
      return;
    }

    // Send rejection to peer
    dataChannel.send(JSON.stringify({
      type: 'file-reject',
      offerId: offer.id,
    }));

    // Remove from offers list
    setFileOffers((prev) => prev.filter((o) => o.id !== offer.id));

    console.log('Rejected file offer:', offer.id);
  };

  const cancelMyOffer = (offer: FileOffer) => {
    if (!dataChannel || dataChannel.readyState !== 'open') {
      return;
    }

    // Send cancellation as a rejection from our side
    dataChannel.send(JSON.stringify({
      type: 'file-reject',
      offerId: offer.id,
    }));

    // Clean up pending file reference
    delete (window as any)[`pendingFile_${offer.id}`];

    // Remove from my offers list
    setMyOffers((prev) => prev.filter((o) => o.id !== offer.id));

    console.log('Cancelled file offer:', offer.id);
  };

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    handleFileSelect(e.dataTransfer.files);
  }, [dataChannel]);

  const formatFileSize = (bytes: number) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return Math.round(bytes / Math.pow(k, i) * 100) / 100 + ' ' + sizes[i];
  };

  return (
    <div className="space-y-6">
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`bg-white dark:bg-gray-800 rounded-2xl shadow-xl p-8 transition-all duration-200 ${isDragging ? 'border-4 border-indigo-500 scale-105' : 'border-2 border-dashed border-gray-300 dark:border-gray-600'
          }`}
      >
        <div className="text-center">
          <svg
            className="mx-auto h-16 w-16 text-gray-400"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
            />
          </svg>
          <h3 className="mt-4 text-lg font-semibold text-gray-800 dark:text-white">
            Share your files
          </h3>
          <p className="mt-2 text-sm text-gray-600 dark:text-gray-300">
            Drag and drop files here, or click to select
          </p>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            className="hidden"
            onChange={(e) => handleFileSelect(e.target.files)}
          />
          <button
            onClick={() => {
              console.log('Button clicked - dataChannel:', dataChannel, 'readyState:', dataChannel?.readyState);
              fileInputRef.current?.click();
            }}
            className="mt-4 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-3 px-6 rounded-xl transition-colors duration-200"
            disabled={!dataChannel || dataChannel.readyState !== 'open'}
          >
            Select Files
          </button>
          {(!dataChannel || dataChannel.readyState !== 'open') && (
            <p className="mt-2 text-sm text-yellow-600 dark:text-yellow-400">
              Waiting for peer to connect...
              {dataChannel && ` (channel state: ${dataChannel.readyState})`}
            </p>
          )}
        </div>
      </div>

      {myOffers.length > 0 && (
        <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl p-6">
          <h3 className="text-lg font-semibold text-gray-800 dark:text-white mb-4">
            My Offers ({myOffers.length})
          </h3>
          <div className="space-y-3">
            {myOffers.map((offer) => (
              <div
                key={offer.id}
                className={`border-2 rounded-xl p-4 ${offer.status === 'accepted'
                    ? 'border-green-200 dark:border-green-900 bg-green-50 dark:bg-green-950'
                    : offer.status === 'rejected'
                      ? 'border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950'
                      : 'border-yellow-200 dark:border-yellow-900 bg-yellow-50 dark:bg-yellow-950'
                  }`}
              >
                <div className="flex items-start justify-between">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-800 dark:text-white truncate">
                      📤 {offer.metadata.name}
                    </p>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                      {formatFileSize(offer.metadata.size)}
                    </p>
                  </div>
                  <div className="ml-4">
                    {offer.status === 'accepted' && (
                      <span className="px-3 py-1 bg-green-600 text-white text-xs font-medium rounded-full">
                        ✓ Accepted
                      </span>
                    )}
                    {offer.status === 'rejected' && (
                      <span className="px-3 py-1 bg-red-600 text-white text-xs font-medium rounded-full">
                        ✗ Rejected
                      </span>
                    )}
                    {offer.status === 'pending' && (
                      <div className="flex items-center gap-2">
                        <span className="px-3 py-1 bg-yellow-600 text-white text-xs font-medium rounded-full">
                          ⏳ Pending
                        </span>
                        <button
                          onClick={() => cancelMyOffer(offer)}
                          className="px-3 py-1 bg-gray-600 hover:bg-gray-700 text-white text-xs font-medium rounded-lg transition-colors"
                          title="Cancel offer"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {fileOffers.length > 0 && (
        <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl p-6">
          <h3 className="text-lg font-semibold text-gray-800 dark:text-white mb-4">
            Available Files ({fileOffers.length})
          </h3>
          <div className="space-y-3">
            {fileOffers.map((offer) => (
              <div
                key={offer.id}
                className="border-2 border-indigo-200 dark:border-indigo-900 bg-indigo-50 dark:bg-indigo-950 rounded-xl p-4"
              >
                <div className="flex items-start justify-between">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-800 dark:text-white truncate">
                      📁 {offer.metadata.name}
                    </p>
                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">
                      {formatFileSize(offer.metadata.size)} • From peer: {offer.fromPeer}
                    </p>
                  </div>
                  <div className="ml-4 flex gap-2">
                    <button
                      onClick={() => acceptFileOffer(offer)}
                      className="px-4 py-2 bg-green-600 hover:bg-green-700 text-white text-sm font-medium rounded-lg transition-colors"
                      title="Accept and download"
                    >
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                      </svg>
                    </button>
                    <button
                      onClick={() => rejectFileOffer(offer)}
                      className="px-4 py-2 bg-red-600 hover:bg-red-700 text-white text-sm font-medium rounded-lg transition-colors"
                      title="Reject"
                    >
                      <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {transfers.length > 0 && (
        <div className="bg-white dark:bg-gray-800 rounded-2xl shadow-xl p-6">
          <h3 className="text-lg font-semibold text-gray-800 dark:text-white mb-4">
            File Transfers
          </h3>
          <div className="space-y-3">
            {transfers.map((transfer, index) => (
              <div
                key={index}
                className="border border-gray-200 dark:border-gray-700 rounded-xl p-4"
              >
                <div className="flex items-center justify-between mb-2">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-800 dark:text-white truncate">
                      {transfer.metadata.name}
                    </p>
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      {formatFileSize(transfer.metadata.size)} •{' '}
                      {transfer.status === 'sending' && 'Sending'}
                      {transfer.status === 'receiving' && 'Receiving'}
                      {transfer.status === 'completed' && 'Completed'}
                      {transfer.status === 'error' && 'Error'}
                    </p>
                  </div>
                  <div className="ml-4">
                    {transfer.status === 'completed' ? (
                      <svg
                        className="w-6 h-6 text-green-500"
                        fill="currentColor"
                        viewBox="0 0 20 20"
                      >
                        <path
                          fillRule="evenodd"
                          d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
                          clipRule="evenodd"
                        />
                      </svg>
                    ) : (
                      <span className="text-sm font-semibold text-indigo-600 dark:text-indigo-400">
                        {Math.round(transfer.progress)}%
                      </span>
                    )}
                  </div>
                </div>
                <div className="w-full bg-gray-200 dark:bg-gray-700 rounded-full h-2">
                  <div
                    className="bg-indigo-600 h-2 rounded-full transition-all duration-300"
                    style={{ width: `${transfer.progress}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
