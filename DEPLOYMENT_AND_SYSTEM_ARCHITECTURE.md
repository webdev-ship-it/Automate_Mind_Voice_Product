# AutomateMind — deployment and system architecture

## 1. The whole system at a glance

```mermaid
flowchart LR
    Dev["Developer<br/>VS Code + Git"] -->|pushes to main| Repo["GitHub repository<br/>webdev-ship-it / Automate_Mind_Voice_Product"]

    Repo -->|frontend workflow| Actions["GitHub Actions<br/>Build client + deploy"]
    Actions -->|client/dist| Hosting["Firebase Hosting<br/>CDN + HTTPS"]

    Repo -->|backend trigger| Build["Google Cloud Build<br/>Buildpacks; context: server/"]
    Build --> Image["Artifact Registry<br/>Container image"]
    Image --> Run["Cloud Run<br/>automatemind-voice-product-api<br/>us-central1"]

    Browser["Admin or visitor browser"] -->|downloads SPA| Hosting
    Browser -->|HTTPS API + secure WebSocket| Run
    Run -->|Firebase Admin SDK + runtime IAM| Firestore["Cloud Firestore<br/>automatemind-voice-product"]
    Browser -->|sign-in and ID token| Auth["Firebase Authentication"]
    Run -->|verify ID token| Auth

    Run -->|reads runtime secrets| SecretManager["Google Secret Manager<br/>Gemini + Resend keys"]
    Run -->|AI text / live voice| Gemini["Google Gemini API"]
    Run -->|lead notification email| Resend["Resend"]
    DomainDNS["DNS provider<br/>optional custom website / mail domains"] -.->|domain records| Hosting
    DomainDNS -.->|sender-domain verification records| Resend

    Billing["Google Cloud billing<br/>usage, budgets, alerts"] -.-> Build
    Billing -.-> Run
    Billing -.-> Firestore
```

## 2. What happens after development

```mermaid
flowchart TD
    Edit["1. Change code in VS Code"] --> Check["2. Run local checks / build"]
    Check --> Commit["3. Commit and push to GitHub main"]
    Commit --> Split{"Two independent deployment pipelines"}

    Split --> FrontTrigger["A. Firebase Hosting workflow<br/>.github/workflows/firebase-hosting-merge.yml"]
    FrontTrigger --> FrontCheckout["GitHub Actions runner<br/>checks out repository"]
    FrontCheckout --> FrontInstall["Installs client dependencies<br/>npm install --include=optional<br/>from client/"]
    FrontInstall --> FrontEnv["Provides VITE_* build values<br/>from GitHub Actions Variables"]
    FrontEnv --> FrontBuild["Vite builds static frontend<br/>client/dist"]
    FrontBuild --> HostingDeploy["Firebase Hosting deploy action<br/>uses Firebase service-account secret"]
    HostingDeploy --> LiveSite["Firebase Hosting live release<br/>global CDN + HTTPS"]

    Split --> BackTrigger["B. Cloud Build trigger<br/>connected to GitHub main"]
    BackTrigger --> BackCheckout["Checks out repository<br/>build context: server/"]
    BackCheckout --> Pack["Google Cloud Buildpacks<br/>Node.js build + server gcp-build"]
    Pack --> Container["Container image stored in<br/>Artifact Registry"]
    Container --> Deploy["Deploys a new Cloud Run revision"]
    Deploy --> LiveAPI["Cloud Run API + WebSocket<br/>runtime service account + secret references"]

    Commit -.-> PR["Pull request workflow<br/>builds frontend + creates Hosting preview channel"]
    PR -.-> Review["Review preview before merge"]

    Local["Manual alternative:<br/>build client, then firebase deploy --only hosting"] -.-> LiveSite
```

## 3. Live application request flow

```mermaid
sequenceDiagram
    autonumber
    actor Admin as Admin browser
    actor Caller as Website visitor
    participant Hosting as Firebase Hosting
    participant Auth as Firebase Authentication
    participant API as Cloud Run Express API
    participant WS as Cloud Run live WebSocket gateway
    participant DB as Cloud Firestore
    participant SM as Secret Manager
    participant AI as Gemini API
    participant Mail as Resend

    Admin->>Hosting: Open dashboard
    Hosting-->>Admin: React SPA files (built client/dist)
    Admin->>Auth: Sign in
    Auth-->>Admin: Firebase ID token
    Admin->>API: HTTPS request + Bearer ID token
    API->>Auth: Verify ID token and admin allowlist
    API->>DB: Read/write through Firebase Admin SDK
    DB-->>API: Agent, settings, leads, and logs
    API-->>Admin: Authorized API response

    Caller->>API: Load /widget/embed.js on client website
    API-->>Caller: Widget script
    Caller->>API: Request public session token / configuration
    API->>DB: Load public agent configuration
    API-->>Caller: Short-lived session token and public config
    Caller->>WS: WSS /ws/live with session token
    WS->>SM: Read Gemini key
    WS->>AI: Stream audio and conversation
    AI-->>WS: Live responses / synthesized voice
    WS-->>Caller: Stream response audio
    opt Caller requests follow-up or submits a lead
        API->>DB: Save lead / conversation data
        API->>SM: Read Resend key
        API->>Mail: Send configured notification
    end
```

## 4. Platform responsibilities and configuration boundaries

```mermaid
mindmap
  root((AutomateMind production))
    Source and change history
      GitHub repository
      main branch
      Push starts both deployments
    Frontend delivery
      GitHub Actions
        Builds client/
        Reads VITE_* from repository Variables
        Deploys client/dist
      Firebase Hosting
        Static React SPA
        CDN and HTTPS
        SPA routes rewrite to index.html
        Optional custom website domain
    Backend delivery and execution
      Google Cloud Build
        Watches repository main
        Buildpacks build server/
        server gcp-build script
      Artifact Registry
        Stores built container images
      Cloud Run
        Runs Express REST API and WebSocket gateway
        Service: automatemind-voice-product-api
        Region: us-central1
        Runtime identity: automatemind-api-runtime
        CLIENT_URL controls browser-origin CORS
    Identity and data
      Firebase Authentication
        Admin signs in
        Browser sends Firebase ID token
        Backend verifies token and admin allowlist
      Cloud Firestore
        Agent configuration and application data
        Browser access governed by Firestore Rules
        Backend Admin SDK access governed by IAM
    External integrations
      Secret Manager
        GEMINI_API_KEY
        RESEND_API_KEY
      Google Gemini API
        AI responses and live voice
      Resend
        Lead and notification emails
        Optional verified sender domain
      DNS provider
        Optional Firebase Hosting domain records
        Separate Resend sender-domain records
    Credentials and safety
      GitHub Actions Variables
        Frontend VITE_* build configuration
        These values are included in browser code
      GitHub Actions Secrets
        Firebase deploy service-account credential
      Secret Manager
        Private server API keys
      Never put Gemini or Resend keys in VITE_* or frontend code
      Billing and budgets alert on usage; they are not automatic spending caps
```

## 5. The deployment path to remember

```mermaid
flowchart LR
    Push["Push to main"] --> A["GitHub Actions<br/>build client"] --> H["Firebase Hosting<br/>website"]
    Push --> B["Cloud Build<br/>build server"] --> C["Artifact Registry<br/>container image"] --> R["Cloud Run<br/>backend"]
    H <-->|HTTPS + WSS| R
    R --> F["Firebase Auth + Firestore"]
    R --> G["Secret Manager → Gemini / Resend"]
```
