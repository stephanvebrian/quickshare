# Coolify Deployment Configuration

## 📋 Coolify Setup Checklist

### 1. Create New Application

Go to Coolify Dashboard → **+ New Resource** → **Application**

---

### 2. Git Configuration

| Setting | Value |
|---------|-------|
| Git Provider | GitHub / GitLab / Gitea |
| Repository | `<your-username>/quickshare` |
| Branch | `main` or `master` |

---

### 3. Build Configuration

| Setting | Value |
|---------|-------|
| Build Pack | **Dockerfile** |
| Dockerfile Location | `Dockerfile` |
| Base Directory | `/` (root) |

---

### 4. Network Configuration

| Setting | Value |
|---------|-------|
| Port | **3000** |
| Exposed Port | 3000 |

---

### 5. Environment Variables

Click **"Environment Variables"** and add:

#### Required Variables

```bash
NODE_ENV=production
```

#### Optional Variables (use defaults)

```bash
# Only add if you need custom values
PORT=3000
HOSTNAME=0.0.0.0
```

---

### 6. Domain Configuration

Choose one:

**Option A: Coolify Subdomain**
- Use auto-generated: `app-name-random.your-coolify-domain.com`

**Option B: Custom Domain**
- Add your domain: `share.yourdomain.com`
- Make sure DNS points to your Coolify server
- SSL will be auto-configured via Let's Encrypt

---

### 7. Advanced Settings (Optional)

#### Health Check
```
Type: HTTP
Path: /
Port: 3000
Interval: 30s
Timeout: 10s
Retries: 3
```

#### Resources
```
CPU: 1 core (minimum 0.5)
Memory: 1GB (minimum 512MB)
```

#### Auto Deploy
- ✅ Enable "Deploy on Push" for automatic deployments

---

## 🚀 Deploy Commands

After configuration, Coolify will run:

```bash
# 1. Clone repository
git clone <your-repo>

# 2. Build Docker image
docker build -t quickshare .

# 3. Run container
docker run -d \
  -p 3000:3000 \
  -e NODE_ENV=production \
  quickshare

# 4. Configure reverse proxy + SSL
# (Coolify handles this automatically)
```

---

## ✅ Post-Deployment Verification

### 1. Check Application Status
- Status should be: ✅ **Running**
- Health check: ✅ **Passing**

### 2. View Logs
```
Coolify Dashboard → Your App → Logs
```

Look for:
```
> Ready on http://0.0.0.0:3000
```

### 3. Test the Application
1. Open your application URL
2. Click "Create New Room"
3. Open another browser/tab
4. Join with the room code
5. Try transferring a file

### 4. Test WebSocket
Open browser console and check for:
```
WebSocket connected
```

---

## 🔄 Update Deployment

### Automatic (Recommended)
1. Enable "Deploy on Push" in Coolify
2. Push changes to Git
3. Coolify auto-deploys

### Manual
1. Go to Coolify Dashboard
2. Select your application
3. Click **"Redeploy"**

---

## 🐛 Troubleshooting

### Build Fails
**Check:**
- Dockerfile exists in repository root
- Node version compatibility (needs 20+)
- All dependencies in package.json

**View logs:**
```
Coolify → Your App → Build Logs
```

### Container Crashes
**Check:**
- Environment variables are set correctly
- Port 3000 is not conflicting
- Enough resources allocated

**View logs:**
```
Coolify → Your App → Runtime Logs
```

### WebSocket Not Working
**Check:**
- Coolify proxy supports WebSocket (it does by default)
- SSL certificate is active
- No firewall blocking WSS connections

**Test WebSocket:**
```bash
# In browser console
ws = new WebSocket('wss://your-domain.com/api/signaling?roomId=test&peerId=test')
```

---

## 📊 Monitoring

### View Metrics
```
Coolify → Your App → Metrics
```

Monitor:
- CPU usage
- Memory usage
- Network traffic
- Container restarts

### Set Alerts (Optional)
Configure notifications for:
- Container stopped
- Health check failed
- High resource usage

---

## 🔐 Security Checklist

- ✅ HTTPS/WSS enabled (auto via Coolify)
- ✅ Non-root user in container
- ✅ Health checks configured
- ✅ No sensitive data in environment variables
- ✅ Auto-restart on failure

---

## 💰 Cost Estimation

Based on resource usage:

**Light Load** (< 50 concurrent users)
- 1 CPU core
- 1GB RAM
- ~$5-10/month on most VPS providers

**Medium Load** (50-200 concurrent users)
- 2 CPU cores
- 2GB RAM
- ~$10-20/month

**Note:** Server only handles signaling, not file transfers!

---

## 🎉 You're All Set!

Your QuickShare app should now be:
- ✅ Running on Coolify
- ✅ Accessible via HTTPS
- ✅ WebSocket working
- ✅ Auto-deploying on git push
- ✅ Auto-scaling and health monitored

**Share your URL and start transferring files!** 🚀
