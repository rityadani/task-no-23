
const services = [
    { id: 'core', url: 'http://localhost:3000/health' },
    { id: 'sarathi', url: 'http://localhost:3001/health' },
    { id: 'executer', url: 'http://localhost:3002/health' },
    { id: 'pravah', url: 'http://localhost:3003/health' }
];

async function checkServiceHealth(service) {
    const statusCard = document.getElementById(`${service.id}-status`);
    const indicator = statusCard.querySelector('.status-indicator');
    const text = statusCard.querySelector('.status-text');

    try {
        const response = await fetch(service.url);
        if (response.ok) {
            indicator.classList.remove('loading', 'unhealthy');
            indicator.classList.add('healthy');
            text.textContent = 'Healthy';
        } else {
            throw new Error('Not healthy');
        }
    } catch (error) {
        indicator.classList.remove('loading', 'healthy');
        indicator.classList.add('unhealthy');
        text.textContent = 'Unhealthy';
    }
}

async function checkAllServices() {
    await Promise.all(services.map(checkServiceHealth));
    setTimeout(checkAllServices, 10000);
}

async function loadRecentEvents() {
    try {
        const response = await fetch('http://localhost:3003/events/recent');
        const data = await response.json();
        const eventsList = document.getElementById('events-list');
        
        if (data.events.length === 0) {
            eventsList.innerHTML = '<p>No events yet</p>';
            return;
        }

        eventsList.innerHTML = data.events.reverse().map(event => `
            <div class="event-card">
                <div class="event-header">
                    <span class="event-service ${event.service}">${event.service.toUpperCase()}</span>
                    <span class="event-timestamp">${new Date(event.timestamp).toLocaleString()}</span>
                </div>
                <div class="event-type">${event.event_type}</div>
                <div class="event-meta">
                    <span>Trace: ${event.trace_id.substring(0, 8)}...</span>
                </div>
                <div class="event-data">${JSON.stringify(event.data, null, 2)}</div>
            </div>
        `).join('');
    } catch (error) {
        console.error(error);
        document.getElementById('events-list').innerHTML = '<p>Failed to load events</p>';
    }
}

async function lookupTrace() {
    const traceId = document.getElementById('trace-id-input').value.trim();
    if (!traceId) return;

    try {
        const response = await fetch(`http://localhost:3003/replay/${traceId}`);
        const data = await response.json();
        const traceResult = document.getElementById('trace-result');

        if (!data.events || data.events.length === 0) {
            traceResult.innerHTML = '<p>No events found for this trace ID</p>';
            return;
        }

        traceResult.innerHTML = data.events.map(event => `
            <div class="event-card">
                <div class="event-header">
                    <span class="event-service ${event.service}">${event.service.toUpperCase()}</span>
                    <span class="event-timestamp">${new Date(event.timestamp).toLocaleString()}</span>
                </div>
                <div class="event-type">${event.event_type}</div>
                <div class="event-data">${JSON.stringify(event.data, null, 2)}</div>
            </div>
        `).join('');
    } catch (error) {
        console.error(error);
        document.getElementById('trace-result').innerHTML = '<p>Failed to lookup trace</p>';
    }
}

document.getElementById('lookup-btn').addEventListener('click', lookupTrace);
document.getElementById('trace-id-input').addEventListener('keypress', (e) => {
    if (e.key === 'Enter') lookupTrace();
});

checkAllServices();
loadRecentEvents();
setInterval(loadRecentEvents, 5000);
