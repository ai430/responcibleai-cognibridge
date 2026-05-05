import React, { useState, useEffect } from 'react';

const RunDemo = () => {
  const [systems, setSystems] = useState([]);
  const [auditTraces, setAuditTraces] = useState([]);
  const [currentStep, setCurrentStep] = useState(0);
  const [logs, setLogs] = useState([]);

  // Mock data structure to simulate the Python demo
  const initialSystems = [
    {
      name: "SWS",
      record: {
        ubid: "UBID-123",
        address: "10 Origin Lane",
        authorised_signatory: "Alice Jones",
        version: 1
      }
    },
    {
      name: "ShopEstablishment",
      record: {
        ubid: "UBID-123",
        address: "10 Origin Lane",
        authorised_signatory: "Alice Jones",
        version: 1
      }
    },
    {
      name: "Factories",
      record: {
        ubid: "UBID-123",
        address: "10 Origin Lane",
        authorised_signatory: "Alice Jones",
        version: 1
      }
    }
  ];

  useEffect(() => {
    setSystems(initialSystems);
    addLog("Initial seeded state loaded");
  }, []);

  const addLog = (message) => {
    const timestamp = new Date().toLocaleTimeString();
    setLogs(prev => [...prev, `[${timestamp}] ${message}`]);
  };

  const updateSystemRecord = (systemName, updates) => {
    setSystems(prev => prev.map(system => {
      if (system.name === systemName) {
        return {
          ...system,
          record: {
            ...system.record,
            ...updates,
            version: system.record.version + 1
          }
        };
      }
      return system;
    }));
  };

  const runStep1 = () => {
    updateSystemRecord("SWS", { address: "24 New Market Road" });
    addLog("Step 1: SWS address updated to '24 New Market Road'");
    setCurrentStep(1);
  };

  const runStep2 = () => {
    updateSystemRecord("Factories", { authorised_signatory: "Brian Smith" });
    addLog("Step 2: Factories signatory updated to 'Brian Smith'");
    setCurrentStep(2);
  };

  const runStep3 = () => {
    // Simulate conflicting updates
    updateSystemRecord("SWS", { address: "24 New Market Road, Suite 5" });
    updateSystemRecord("Factories", { address: "24 New Market Road, Floor 2" });
    addLog("Step 3: Near-simultaneous conflicting address updates applied");
    setCurrentStep(3);
  };

  const runReconciliation = () => {
    // In a real implementation, this would call the reconciliation logic
    addLog("Step 4: Reconciliation initiated for UBID-123");
    setCurrentStep(4);
  };

  const resetDemo = () => {
    setSystems(initialSystems);
    setAuditTraces([]);
    setCurrentStep(0);
    setLogs(["Initial seeded state loaded"]);
  };

  return (
    <div style={{ padding: '20px', fontFamily: 'Arial, sans-serif' }}>
      <h1>CogniBridge Demo - React Version</h1>

      <div style={{ display: 'flex', gap: '20px', marginBottom: '20px' }}>
        <div style={{ flex: 1 }}>
          <h2>Current State by System</h2>
          <div style={{ border: '1px solid #ccc', padding: '10px', borderRadius: '5px' }}>
            {systems.map(system => (
              <div key={system.name} style={{ marginBottom: '10px' }}>
                <strong>{system.name}:</strong>
                <div style={{ marginLeft: '20px' }}>
                  <div>UBID: {system.record.ubid}</div>
                  <div>Address: {system.record.address}</div>
                  <div>Signatory: {system.record.authorised_signatory}</div>
                  <div>Version: {system.record.version}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div style={{ flex: 1 }}>
          <h2>Demo Controls</h2>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <button
              onClick={runStep1}
              disabled={currentStep >= 1}
              style={{
                padding: '10px',
                backgroundColor: currentStep >= 1 ? '#ccc' : '#007bff',
                color: 'white',
                border: 'none',
                borderRadius: '5px',
                cursor: currentStep >= 1 ? 'not-allowed' : 'pointer'
              }}
            >
              Step 1: Update SWS Address
            </button>

            <button
              onClick={runStep2}
              disabled={currentStep >= 2}
              style={{
                padding: '10px',
                backgroundColor: currentStep >= 2 ? '#ccc' : '#28a745',
                color: 'white',
                border: 'none',
                borderRadius: '5px',
                cursor: currentStep >= 2 ? 'not-allowed' : 'pointer'
              }}
            >
              Step 2: Update Factories Signatory
            </button>

            <button
              onClick={runStep3}
              disabled={currentStep >= 3}
              style={{
                padding: '10px',
                backgroundColor: currentStep >= 3 ? '#ccc' : '#ffc107',
                color: 'black',
                border: 'none',
                borderRadius: '5px',
                cursor: currentStep >= 3 ? 'not-allowed' : 'pointer'
              }}
            >
              Step 3: Conflicting Updates
            </button>

            <button
              onClick={runReconciliation}
              disabled={currentStep >= 4}
              style={{
                padding: '10px',
                backgroundColor: currentStep >= 4 ? '#ccc' : '#dc3545',
                color: 'white',
                border: 'none',
                borderRadius: '5px',
                cursor: currentStep >= 4 ? 'not-allowed' : 'pointer'
              }}
            >
              Step 4: Run Reconciliation
            </button>

            <button
              onClick={resetDemo}
              style={{
                padding: '10px',
                backgroundColor: '#6c757d',
                color: 'white',
                border: 'none',
                borderRadius: '5px',
                cursor: 'pointer',
                marginTop: '10px'
              }}
            >
              Reset Demo
            </button>
          </div>
        </div>
      </div>

      <div>
        <h2>Activity Log</h2>
        <div
          style={{
            border: '1px solid #ccc',
            padding: '10px',
            borderRadius: '5px',
            height: '200px',
            overflowY: 'auto',
            backgroundColor: '#f8f9fa',
            fontFamily: 'monospace',
            fontSize: '14px'
          }}
        >
          {logs.map((log, index) => (
            <div key={index} style={{ marginBottom: '5px' }}>
              {log}
            </div>
          ))}
        </div>
      </div>

      <div style={{ marginTop: '20px', padding: '10px', backgroundColor: '#e9ecef', borderRadius: '5px' }}>
        <h3>About This Demo</h3>
        <p>
          This React component demonstrates the CogniBridge interop system functionality.
          It simulates the Python demo by allowing interactive exploration of business record
          synchronization across different service systems (SWS, ShopEstablishment, Factories).
        </p>
        <p>
          <strong>Created by ResponCibleAI</strong>
        </p>
      </div>
    </div>
  );
};

export default RunDemo;