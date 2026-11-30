## First response in Kubernetes

When a workload is unhealthy, start with the user's symptom and the affected service. Then move from broad status to the specific object and recent events; do not begin by restarting everything.

Check whether pods are scheduled and ready, inspect events and container state, and compare the desired replica count with what is running. Distinguish common signals: an image-pull failure points toward image access or naming; repeated restarts call for logs and termination details; pending pods may indicate scheduling constraints or capacity.

Use a reversible, scoped action only after understanding its likely effect. Verify the service recovers and report what evidence is still missing.

## Practise it

**Practice:** Explain how you would investigate a deployment whose pods are repeatedly restarting.