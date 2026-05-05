# CogniBridge Prototype

A prototype demonstrating interoperability between a central system (SWS) and department systems (Shop Establishment and Factories) with a Node.js backend and React frontend.

Features:
- Propagates business updates for a shared UBID to every registered system
- Maintains a complete audit trail for each write
- Detects and resolves near-simultaneous conflicts
- Supports end-to-end request tracing and reconciliation
- React UI for submitting updates, viewing system state, and inspecting traces

## Installation

### Prerequisites

- **Node.js** (version 16 or higher)
- **Python** (version 3.8 or higher) - required for running the Python demo
- **npm** or **yarn** package manager

### Backend Setup

1. Clone or download the project to your local machine

2. Install Node.js dependencies:
```bash
npm install
```

3. Install Python dependencies (for the demo):
```bash
pip install -r requirements.txt
```

Or if you don't have a requirements.txt file, install the required packages:
```bash
pip install datetime
```

Note: The `datetime` module is part of Python's standard library, so no additional installation is needed.

## Running the Application

### Option 1: Full Web Application (Recommended)

1. Start the backend server and frontend:
```bash
npm start
```

2. Open your browser and navigate to:
```
http://localhost:4000
```

This will launch the complete web application with all portal interfaces.

### Option 2: Python Demo (Console Version)

Run the original Python demonstration script:

```bash
python run_demo.py
```

This will execute the demo in the console, showing:
- Initial system state
- Business record updates across systems
- Conflict resolution
- Audit trail tracing
- Reconciliation process

### Option 3: React Demo Component

If you want to use the React version of the demo:

1. Make sure the backend is running (`npm start`)

2. The React demo component (`RunDemo.jsx`) can be integrated into any React application or viewed by opening the portal apps

## Portal Applications

The web application provides three separate React portal interfaces:

- **SWS Portal** (`/apps/sws/`) — Central system portal
- **Factories Portal** (`/apps/factories/`) — Factories department portal
- **Shop Portal** (`/apps/shop/`) — Shop establishment portal

Each portal includes:
- Role-based authentication (PAN / Officer login)
- Interactive dashboard with service forms
- Real-time audit logs filtered by UBID
- Request tracing and reconciliation tools
- Conflict resolution controls

## API Endpoints

The backend provides RESTful API endpoints:

### Core Operations
- `POST /update` — Submit business record updates
- `GET /entity/:ubid` — Retrieve current record state
- `GET /audit/:ubid` — Get audit trail for a UBID
- `GET /trace/:requestId` — Trace a specific request
- `POST /retry` — Retry failed operations
- `POST /reconcile` — Reconcile system conflicts

### Portal-Specific Routes
- `GET /portal/:system/:ubid` — Portal-optimized data retrieval
- `POST /portal/update` — Portal update submission
- `GET /portal/trace/:requestId` — Portal trace viewing

## Project Structure

```
cognibridge/
├── backend/
│   ├── server.js          # Express server with API endpoints
│   ├── model.js           # Business record and audit models
│   ├── mongoModels.js     # MongoDB integration (optional)
│   └── persistence.js     # Data persistence layer
├── frontend/
│   └── public/
│       ├── index.html           # Portal launcher
│       ├── apps/
│       │   ├── shared/
│       │   │   ├── portal-common.js    # Shared React utilities
│       │   │   └── portal-style.css    # Portal styling
│       │   ├── portal-app.js           # Main portal component
│       │   ├── sws/index.html          # SWS portal
│       │   ├── factories/index.html    # Factories portal
│       │   └── shop/index.html         # Shop portal
│       └── assets/                     # Static assets
├── coginebridge/           # Python backend modules
│   ├── __init__.py
│   ├── interop.py          # Interoperability layer
│   ├── model.py            # Python data models
│   └── systems.py          # Service system implementations
├── tests/                  # Test files
├── run_demo.py             # Python demo script
├── RunDemo.jsx             # React demo component
├── package.json            # Node.js dependencies and scripts
└── README.md               # This file
```

## Development

### Adding New Systems

1. Create a new service system in `coginebridge/systems.py`
2. Register it in the InteropLayer in your demo script
3. Add corresponding portal UI in `frontend/public/apps/`

### Customizing Portals

Each portal can be customized by:
- Modifying the HTML entry points in `frontend/public/apps/`
- Updating shared styles in `portal-style.css`
- Extending the portal component in `portal-app.js`

## Troubleshooting

### Common Issues

1. **Port 4000 already in use**
   - Change the port in `backend/server.js` or stop other services using port 4000

2. **Python demo fails**
   - Ensure Python 3.8+ is installed
   - Check that all imports in `run_demo.py` are available

3. **Frontend not loading**
   - Verify Node.js and npm are installed
   - Run `npm install` to ensure all dependencies are installed
   - Check browser console for JavaScript errors

### Getting Help

- Check the audit logs in the portal UI for detailed error information
- Use the trace functionality to debug failed requests
- Review the console output when running the Python demo

---

**Created by ResponCibleAI**
