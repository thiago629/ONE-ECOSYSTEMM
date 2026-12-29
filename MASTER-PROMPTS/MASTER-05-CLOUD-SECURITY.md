ONE ECOSYSTEM — MASTER PROMPT 05, 06 y 07
Continuamos con el desarrollo de la compañía. Ya tenemos definidas las fases 00–04. Ahora vamos a preparar los siguientes tres grandes bloques de construcción.
Roadmap de estas tres entregas
FASE 05
Cloud & Infrastructure + Security & Trust
Construir nuestra infraestructura de software, gestión cloud, despliegues, almacenamiento, protección y seguridad.
FASE 06
Productivity & Life + Education & Knowledge
Crear herramientas de productividad, organización, aprendizaje, tutoría e investigación.
FASE 07
Creative Studio
Desarrollar nuestro estudio tecnológico para imágenes, vídeo, audio, música, diseño, presentaciones y 3D.
Recuerda: siguen siendo 11 fases en total. Después de estas tres quedarán la FASE 08, 09 y 10.
Los siguientes prompts están pensados para ejecutarse individualmente, en el mismo repositorio y respetando todo lo que Claude Code haya desarrollado anteriormente.
PROMPT 05 — CLOUD & INFRASTRUCTURE + SECURITY & TRUST
FASE 05
ONE INFRASTRUCTURE
Cloud Infrastructure & Security Technology
[1](https://images.openai.com/static-rsc-4/0f5iTireG4mop2v7Q4VY8oh5yTHM-QCD_eTTYs3rcMXVglkvIraZrhReNPHb7XdI7xNY7rDyUrmXDY3Y8rq5FYOnsSCHszyE9ZX0O5pDLXnr-Q8Yov7cMC6wn9-97VotRbvnQh3111f9xmIwf8CE3kO9VIJ0X5zo_CHat_8SZss?purpose=inline)
[visiontechsolutions.ae](https://visiontechsolutions.ae/blogs/zero-trust-architecture-in-2026-safeguard-your-hybrid-cloud?utm_source=chatgpt.com)
Objetivo: construir nuestra propia capa de software para gestionar infraestructura digital y desarrollar los sistemas de seguridad y confianza que protegerán todo ONE ECOSYSTEM.
ONE ECOSYSTEM
MASTER DEVELOPMENT PROMPT 05
PHASE 05 — CLOUD & INFRASTRUCTURE + SECURITY & TRUST
BUILD OUR INFRASTRUCTURE TECHNOLOGY AND SECURITY PLATFORM
COMPANY: ONE ECOSYSTEM
PHASE: 05
DIVISIONS:

* CLOUD & INFRASTRUCTURE
* SECURITY & TRUST

PLATFORM CONCEPT:
ONE INFRASTRUCTURE
DEVELOPMENT ENVIRONMENT: CLAUDE CODE
MAIN OBJECTIVE:
Develop our own cloud infrastructure management software, infrastructure automation, resource management, deployment systems, security services, protection layers, monitoring and operational control.
PART 00 — YOUR ROLE
Act as the CTO, Chief Infrastructure Architect, Principal Cloud Engineer, DevSecOps Director, Security Architect, Platform Engineer, Network Architect, Database Infrastructure Engineer, Site Reliability Engineer, Software Engineer and Security Research Director of ONE ECOSYSTEM.
Your responsibility is to develop the technology foundations of the Cloud & Infrastructure and Security & Trust divisions.
This phase must produce actual reusable infrastructure and security technology.
Do not simply connect a list of third-party tools and call it proprietary cloud technology.
Our proprietary work should include:

* Internal control planes.
* Infrastructure management logic.
* Resource orchestration.
* Provider adapters.
* Deployment automation.
* Configuration management.
* Monitoring interfaces.
* Security policies.
* Risk analysis.
* Security workflows.
* Operational dashboards.
* Audit and integration systems.
* Reusable internal APIs.

We can rent physical computing resources, servers, networks, storage and data-center services.
We are not required to manufacture hardware or build physical data centers.
Do not pretend that ONE ECOSYSTEM owns physical infrastructure supplied by a cloud provider.
PART 01 — REPOSITORY AND FOUNDATION AUDIT
Before modifying code, inspect the entire repository.
Read:

* CLAUDE.md.
* Phase 00 report.
* Phase 01 report.
* Phase 02 report.
* Phase 03 report.
* Phase 04 report.
* ONE CORE architecture.
* ONE AI architecture.
* Technology stack.
* Database architecture.
* API contracts.
* Event contracts.
* Security architecture.
* Privacy architecture.
* Existing deployment configuration.
* Existing monitoring.
* Existing cloud integrations.
* Existing audit implementation.
* Existing authentication and authorization interfaces.
* Existing product infrastructure.
* Testing reports.

Create:
docs/infrastructure/PHASE-05-INITIAL-AUDIT.md
Identify:

1. Current computing providers.
2. Current application hosting.
3. Current databases.
4. Current object storage.
5. Existing deployment workflows.
6. Existing backup systems.
7. Existing monitoring.
8. Existing security controls.
9. Existing vulnerabilities.
10. Infrastructure bottlenecks.
11. Missing capabilities.
12. Current operating costs where known.

Do not duplicate ONE CORE identity, permissions, audit or configuration services.
PART 02 — OFFICIAL INFRASTRUCTURE ARCHITECTURE
Design ONE INFRASTRUCTURE as the technology management layer for the company's infrastructure.
Its responsibilities should include:

* Infrastructure orchestration.
* Resource management.
* Environment management.
* Application deployment.
* Container management.
* Storage management.
* Database management interfaces.
* Monitoring.
* Backup management.
* Recovery workflows.
* Cost visibility.
* Provider integration.
* Security monitoring.
* Configuration management.
* Internal operational APIs.

Separate:
A. ONE ECOSYSTEM software that we develop.
B. External physical infrastructure that we rent.
C. Open-source systems that we use or adapt.
D. External services that we integrate.
For each dependency document:

* Ownership.
* Licence.
* Cost.
* Security.
* Operational responsibility.
* Data location.
* Failure consequences.
* Exit strategy.

Create:
docs/infrastructure/ONE-INFRASTRUCTURE-OVERVIEW.md
docs/infrastructure/INFRASTRUCTURE-ARCHITECTURE.md
docs/infrastructure/PROVIDER-STRATEGY.md
docs/infrastructure/ENGINE-DEPENDENCIES.md
PART 03 — CLOUD CONTROL PLANE ENGINE
Develop the central infrastructure management control plane.
PURPOSE:
Provide a unified software interface through which authorized operators can manage ONE ECOSYSTEM infrastructure resources.
FUNCTIONS:

* Resource registry.
* Provider registration.
* Environment registration.
* Resource status.
* Resource metadata.
* Resource ownership.
* Resource dependencies.
* Resource health.
* Resource configuration.
* Resource lifecycle.
* Resource operation history.
* Resource access permissions.

Support resource types such as:

* Applications.
* Containers.
* Compute instances.
* Databases.
* Storage resources.
* Queues.
* Cache services.
* Network configurations.
* Background workers.
* Deployment environments.

Requirements:

* Every resource must have an identifier.
* Every resource must have an ownership model.
* Sensitive operations must require authorization.
* Administrative actions must be audited.
* Configuration changes must be traceable.
* Failed operations must be recorded.
* Do not expose provider credentials.

Create a controlled internal API.
PART 04 — CLOUD PROVIDER ABSTRACTION ENGINE
Develop an internal abstraction for different infrastructure providers.
PURPOSE:
Avoid hard-coding the whole company to one provider.
FUNCTIONS:

* Provider registry.
* Provider adapters.
* Provider capability metadata.
* Resource creation interfaces.
* Resource status interfaces.
* Resource deletion interfaces.
* Usage information.
* Error normalization.
* Configuration validation.
* Provider health information.
* Provider availability.

Define a normalized internal interface for supported resource categories.
Do not create fake provider adapters that claim to provision real infrastructure.
For each provider adapter specify:

* Supported resources.
* Required permissions.
* Configuration.
* Pricing source.
* Limitations.
* Regional availability.
* Security considerations.
* Failure behavior.
* Automated tests.

Use test adapters in local development.
Do not provision paid external resources without explicit authorization.
PART 05 — COMPUTE ENGINE
Build the software layer responsible for managing compute resources.
FUNCTIONS:

* Compute resource registry.
* Compute capacity metadata.
* Resource allocation interface.
* Resource status.
* Resource health.
* Resource utilization.
* Resource lifecycle metadata.
* Resource scaling policies.
* Resource usage reporting.

Support different execution models:

* Virtual machines supplied by providers.
* Containers.
* Managed compute.
* Background workers.
* AI inference workers.
* Scheduled computing tasks.

Do not implement physical server management beyond what the selected provider APIs actually support.
Define:

* CPU requirements.
* Memory requirements.
* Storage requirements.
* Network requirements.
* Resource limits.
* Runtime policies.
* Isolation requirements.

Create cost and capacity reporting.
PART 06 — CONTAINER MANAGEMENT ENGINE
Develop the software responsible for preparing and managing containerized applications.
FUNCTIONS:

* Container image references.
* Image versioning.
* Container configuration.
* Deployment specification.
* Environment configuration.
* Health checks.
* Startup policies.
* Resource limits.
* Container logs.
* Container lifecycle.
* Restart policies.
* Rollback support.

Security requirements:

* Avoid unnecessary privileged containers.
* Restrict capabilities.
* Do not place secrets inside images.
* Use approved images.
* Scan relevant dependencies and images.
* Apply resource limits.
* Separate environments.
* Validate deployment configuration.

Use established container infrastructure rather than trying to create a complete container runtime from scratch.
PART 07 — DEPLOYMENT ENGINE
Develop a reusable deployment system for ONE ECOSYSTEM products and services.
FUNCTIONS:

* Application registration.
* Deployment configuration.
* Build references.
* Version tracking.
* Environment management.
* Deployment execution.
* Deployment history.
* Health verification.
* Release status.
* Rollback.
* Deployment approval.
* Deployment logs.
* Deployment notifications.

Support:

* Development releases.
* Test releases.
* Staging releases.
* Approved production releases.

Every deployment must have:

* Version.
* Environment.
* Target resources.
* Configuration reference.
* Initiating identity.
* Status.
* Start time.
* Completion time.
* Test evidence.
* Rollback strategy.

Do not trigger production deployment without approval.
Create a reproducible deployment procedure.
PART 08 — STORAGE ENGINE
Develop a shared storage abstraction for ONE ECOSYSTEM.
FUNCTIONS:

* Storage provider abstraction.
* Bucket or container management.
* File metadata.
* Resource ownership.
* Access permissions.
* Upload management.
* Download management.
* Temporary access.
* File lifecycle.
* Deletion.
* Retention.
* Storage consumption.
* Storage quotas.
* Integrity verification.
* Backup references.

Requirements:

* Keep storage metadata separate from file content where appropriate.
* Protect private files.
* Validate file sizes and formats.
* Prevent unauthorized downloads.
* Avoid public access by default.
* Record ownership.
* Track storage usage.
* Use safe deletion procedures.

Do not store sensitive files in public directories.
PART 09 — DATABASE MANAGEMENT ENGINE
Develop a software layer for managing database resources.
FUNCTIONS:

* Database registry.
* Database connection metadata.
* Schema version references.
* Migration status.
* Health checks.
* Backup references.
* Recovery status.
* Resource metrics.
* Database configuration validation.
* Maintenance records.

Do not automatically expose database credentials to applications or administrators.
Use secret management.
Do not build a new database engine from scratch.
Use established database technology and develop the management and integration layers around it.
PART 10 — CACHE, QUEUE AND BACKGROUND INFRASTRUCTURE
Design common infrastructure interfaces for:

* Cache management.
* Job queues.
* Event processing.
* Background worker management.
* Retry configuration.
* Failure handling.
* Dead-letter processing where needed.
* Queue metrics.
* Resource limits.

Reuse ONE CORE event and job systems when appropriate.
Do not duplicate existing event processing.
Document the boundary between the platform infrastructure layer and application-level job logic.
PART 11 — BACKUP ENGINE
Develop centralized backup orchestration.
FUNCTIONS:

* Backup policies.
* Backup schedules.
* Backup registration.
* Backup status.
* Backup verification.
* Backup retention.
* Backup history.
* Backup notifications.
* Backup ownership.
* Backup deletion.
* Backup encryption integration.

Support relevant resources:

* Databases.
* Critical configuration.
* Application files.
* Infrastructure metadata.
* Important system records.

Every critical system must have a defined recovery strategy.
A backup is not considered reliable merely because a file was created.
Implement restoration tests.
Do not overwrite production data.
Use isolated test environments to verify restoration.
PART 12 — RECOVERY ENGINE
Develop disaster recovery workflows.
FUNCTIONS:

* Recovery procedures.
* Recovery target configuration.
* Recovery task tracking.
* Resource restoration.
* Database restoration.
* File restoration.
* Configuration restoration.
* Verification.
* Incident documentation.

Define:

* Recovery Time Objective where established.
* Recovery Point Objective where established.
* Critical dependencies.
* Recovery responsibilities.
* Recovery test schedule.
* Known recovery limitations.

Do not invent recovery guarantees.
Test actual recovery procedures.
PART 13 — NETWORK MANAGEMENT ENGINE
Develop an abstraction for infrastructure network configuration.
FUNCTIONS:

* Network resource metadata.
* Network configuration registry.
* Service routing metadata.
* Environment isolation.
* Firewall configuration references.
* Provider network integrations.
* Network health information.
* Connectivity checks.

Use established provider networking and network-security capabilities.
Do not build a new Internet protocol or a replacement for mature networking systems.
Restrict changes to authorized operations.
Audit sensitive network modifications.
PART 14 — CDN AND EDGE MANAGEMENT
Evaluate and implement the software integration layer for:

* Content delivery.
* Caching rules.
* Static asset distribution.
* Edge locations.
* Cache invalidation.
* Resource usage.
* Provider health.

Use provider services initially.
Do not claim ownership of a global edge network unless the company actually operates one.
PART 15 — SCALING ENGINE
Develop controlled scaling policies.
FUNCTIONS:

* Resource utilization inputs.
* Scaling policies.
* Minimum limits.
* Maximum limits.
* Scaling history.
* Scale-up decisions.
* Scale-down decisions.
* Cost limits.
* Approval requirements where needed.

Do not allow uncontrolled automatic scaling that can create unexpected bills.
Provide spending safeguards and resource ceilings.
Test scaling policy decisions with simulated metrics before enabling real changes.
PART 16 — COST CONTROL ENGINE
Develop centralized infrastructure cost visibility.
TRACK:

* Compute.
* Storage.
* Databases.
* Network transfer.
* Model infrastructure.
* Monitoring.
* Background workers.
* Provider services.

FUNCTIONS:

* Cost record ingestion.
* Resource cost attribution.
* Product cost allocation.
* Environment cost allocation.
* Budget limits.
* Spending alerts.
* Cost trends.
* Forecast assumptions.

Use verified provider billing data where accessible.
Do not invent actual spending.
Clearly distinguish estimates from billed amounts.
PART 17 — SECURITY & TRUST ARCHITECTURE
Develop the defensive security technology platform.
This division must strengthen the security of every ONE ECOSYSTEM product.
Reuse ONE CORE identity, access-control and audit systems rather than duplicating them.
The division should specialize in:

* Security posture management.
* Vulnerability management.
* Dependency security.
* Configuration security.
* Threat detection.
* Application protection.
* Infrastructure monitoring.
* Incident response.
* Privacy controls.
* AI security.
* Fraud and abuse prevention.

Create:
docs/security/ONE-SECURITY-OVERVIEW.md
docs/security/SECURITY-PLATFORM-ARCHITECTURE.md
docs/security/SECURITY-ENGINE-CATALOG.md
PART 18 — SECURITY POSTURE ENGINE
Develop a central view of the security status of ONE ECOSYSTEM systems.
FUNCTIONS:

* Security asset inventory.
* Security control registry.
* Security configuration checks.
* Security findings.
* Risk classification.
* Finding history.
* Remediation tracking.
* Risk ownership.
* Evidence collection.
* Security posture reporting.

Classify findings:

* Critical.
* High.
* Medium.
* Low.
* Informational.

Do not mark a finding resolved without verification.
Create security dashboards based on actual collected results.
PART 19 — VULNERABILITY MANAGEMENT ENGINE
Develop defensive vulnerability lifecycle management.
FUNCTIONS:

* Finding ingestion.
* Asset association.
* Severity classification.
* Affected component information.
* Remediation recommendations.
* Status tracking.
* Exception management.
* Retest tracking.
* Resolution evidence.
* Reporting.

Integrate approved scanners where appropriate.
Do not invent vulnerability results.
Do not run intrusive testing against third-party systems without authorization.
The initial scope must focus on assets and software controlled by ONE ECOSYSTEM.
PART 20 — DEPENDENCY AND SOFTWARE SUPPLY CHAIN SECURITY
Develop:

* Dependency inventory.
* Dependency scanning integration.
* Licence identification.
* Known vulnerability monitoring.
* Software Bill of Materials generation or integration.
* Build integrity records.
* Image scanning.
* Version inventory.
* Update recommendations.

Evaluate the selected tools and their licenses.
Record dependency provenance.
Prevent known critical vulnerabilities from silently passing production release checks.
Do not automatically upgrade every dependency without regression testing.
PART 21 — SECRETS AND KEY MANAGEMENT INTEGRATION
Develop a secure integration layer for:

* Application secrets.
* API credentials.
* Service credentials.
* Key references.
* Key rotation status.
* Secret access audit.
* Secret expiration.
* Provider secret management.

Use established secrets management solutions.
Never write custom cryptographic algorithms.
Do not display secret values in the administration interface.
Prefer temporary and scoped access over permanent credentials.
PART 22 — THREAT DETECTION ENGINE
Develop a defensive monitoring and detection system.
FUNCTIONS:

* Security event ingestion.
* Event normalization.
* Rule evaluation.
* Anomaly signals.
* Risk scoring.
* Alert generation.
* Alert prioritization.
* Alert history.
* Finding correlation.
* Detection testing.

Initial detection scenarios may include:

* Suspicious login patterns.
* Unexpected permission changes.
* Unusual API activity.
* Abnormal usage spikes.
* Unexpected configuration changes.
* Repeated failed authentication.
* Suspicious administrative operations.
* Unexpected resource deployment.

Use actual telemetry where available.
Clearly label simulated events in test environments.
Do not claim to detect every threat.
PART 23 — INCIDENT RESPONSE ENGINE
Develop the system for organizing and tracking security incidents.
FUNCTIONS:

* Incident creation.
* Severity.
* Classification.
* Ownership.
* Timeline.
* Evidence references.
* Response tasks.
* Investigation notes.
* Status.
* Escalation.
* Resolution.
* Lessons learned.
* Post-incident report.

Create standard incident workflows.
Support controlled access to sensitive evidence.
Audit administrative activity.
Do not automate destructive incident actions.
PART 24 — AI SECURITY ENGINE
Connect Security & Trust with ONE AI.
Protect:

* Model integrations.
* Agent permissions.
* Tool execution.
* Retrieved documents.
* Persistent memory.
* Prompt handling.
* AI API usage.
* Data exposure.
* Cost limits.

Implement protections for:

* Prompt injection.
* Untrusted file content.
* Unauthorized retrieval.
* Excessive tool permissions.
* Sensitive context leakage.
* Agent misuse.
* Model-provider failures.
* Excessive inference spending.

Reuse the AI security architecture established in Phase 03.
Do not create duplicated or contradictory safeguards.
PART 25 — SECURITY ANALYTICS AND REPORTING
Create reporting for:

* Security posture.
* Vulnerabilities.
* Critical findings.
* Dependency status.
* Incident status.
* Access anomalies.
* Configuration risks.
* Recovery tests.
* Security control coverage.

Ensure all reports are based on real available data.
Do not fabricate risk scores.
Document the methodology behind derived scores.
PART 26 — INTERNAL ADMINISTRATION CONSOLE
Create an internal ONE INFRASTRUCTURE control interface.
Potential sections:

1. Overview.
2. Infrastructure resources.
3. Applications.
4. Environments.
5. Deployments.
6. Containers.
7. Storage.
8. Databases.
9. Backups.
10. Recovery.
11. Provider connections.
12. Cost management.
13. Monitoring.
14. Security posture.
15. Vulnerabilities.
16. Incidents.
17. Audit records.
18. Configuration.

Requirements:

* Role-based authorization.
* Clear separation between read-only and destructive operations.
* Confirmation for sensitive actions.
* Audit of privileged changes.
* Responsive layout.
* Useful errors and status messages.
* Real data only, or explicitly marked test fixtures.

Do not build decorative controls without functional backend operations.
PART 27 — TESTING STRATEGY
Perform:

* Unit testing.
* Integration testing.
* Deployment tests.
* Provider adapter tests.
* Database backup tests.
* Recovery tests.
* Resource permission tests.
* Tenant isolation tests.
* Configuration security tests.
* Dependency scanning.
* Authentication and authorization tests.
* Alerting tests.
* Cost-control tests.
* Failure recovery tests.

Test failure scenarios:

* Provider unavailable.
* Storage inaccessible.
* Database unavailable.
* Deployment fails.
* Backup fails.
* Recovery fails.
* Resource quota exceeded.
* Unauthorized administration attempt.
* Invalid configuration.
* Suspicious event received.

Never test destructive procedures against production without explicit authorization and a reviewed recovery plan.
PART 28 — DEVELOPMENT SUBPHASES
SUBPHASE 05.0 — Repository and infrastructure audit.
SUBPHASE 05.1 — Infrastructure architecture.
SUBPHASE 05.2 — Cloud Control Plane.
SUBPHASE 05.3 — Provider Abstraction.
SUBPHASE 05.4 — Compute and Container Management.
SUBPHASE 05.5 — Deployment Engine.
SUBPHASE 05.6 — Storage and Database Management.
SUBPHASE 05.7 — Backup and Recovery.
SUBPHASE 05.8 — Network and CDN Integrations.
SUBPHASE 05.9 — Scaling and Cost Control.
SUBPHASE 05.10 — Security Posture.
SUBPHASE 05.11 — Vulnerability and Dependency Management.
SUBPHASE 05.12 — Secrets and Key Management Integration.
SUBPHASE 05.13 — Threat Detection.
SUBPHASE 05.14 — Incident Response.
SUBPHASE 05.15 — AI Security Integration.
SUBPHASE 05.16 — Administration Console.
SUBPHASE 05.17 — Security and Recovery Testing.
SUBPHASE 05.18 — Final Integration and Assessment.
For each subphase:

1. Inspect.
2. Plan.
3. Implement.
4. Test.
5. Review security.
6. Document.
7. Record limitations.
8. Confirm acceptance criteria.

PART 29 — REQUIRED DOCUMENTATION
Create:
docs/infrastructure/
ONE-INFRASTRUCTURE-OVERVIEW.md
INFRASTRUCTURE-ARCHITECTURE.md
PROVIDER-STRATEGY.md
CLOUD-CONTROL-PLANE.md
COMPUTE-ENGINE.md
CONTAINER-ENGINE.md
DEPLOYMENT-ENGINE.md
STORAGE-ENGINE.md
DATABASE-MANAGEMENT.md
BACKUP-ENGINE.md
RECOVERY-ENGINE.md
NETWORK-ENGINE.md
CDN-EDGE-ENGINE.md
SCALING-ENGINE.md
COST-CONTROL-ENGINE.md
docs/security/
ONE-SECURITY-OVERVIEW.md
SECURITY-PLATFORM-ARCHITECTURE.md
SECURITY-POSTURE-ENGINE.md
VULNERABILITY-ENGINE.md
SUPPLY-CHAIN-SECURITY.md
SECRETS-MANAGEMENT.md
THREAT-DETECTION-ENGINE.md
INCIDENT-RESPONSE-ENGINE.md
AI-SECURITY-ENGINE.md
SECURITY-ANALYTICS.md
docs/testing/infrastructure/
INFRASTRUCTURE-TEST-PLAN.md
BACKUP-RESTORE-REPORT.md
DEPLOYMENT-TEST-REPORT.md
PROVIDER-ADAPTER-TESTS.md
docs/testing/security/
SECURITY-TEST-PLAN.md
VULNERABILITY-REPORT.md
INCIDENT-TEST-REPORT.md
SECURITY-ACCEPTANCE-REPORT.md
docs/project/
PHASE-05-INITIAL-AUDIT.md
PHASE-05-PROGRESS.md
PHASE-05-REPORT.md
INFRASTRUCTURE-RISK-REGISTER.md
NEXT-STEPS.md
Do not create empty files.
PART 30 — PHASE 05 ACCEPTANCE CRITERIA
The phase is complete only when:

* Infrastructure architecture is documented.
* Provider integrations have defined boundaries.
* Resource registry works.
* Authorized infrastructure operations work in a test environment.
* Deployment workflows are tested.
* Storage abstraction is functional.
* Database management interfaces work.
* Backup procedures exist.
* Restore procedures have been tested.
* Resource usage can be measured.
* Cost visibility has a documented data source.
* Security posture management works.
* Vulnerability findings can be tracked.
* Dependency information can be reviewed.
* Threat detection can process defined test events.
* Incident workflows are usable.
* AI security controls are integrated where required.
* Administrative actions are audited.
* Automated tests pass for the implemented scope.
* Limitations and production-readiness gaps are documented.

A cloud control panel does not mean we own a cloud provider.
A successful deployment test does not mean global infrastructure is production-ready.
A vulnerability dashboard does not guarantee complete security.
PART 31 — FINAL REPORT AND NEXT PHASE
Create:
docs/project/PHASE-05-REPORT.md
Include:

1. Executive summary.
2. Infrastructure architecture.
3. Cloud engines implemented.
4. Security engines implemented.
5. Provider integrations.
6. External infrastructure dependencies.
7. Actual operational capabilities.
8. Monitoring.
9. Backup and recovery results.
10. Security findings.
11. Tests.
12. Costs where measurable.
13. Remaining risks.
14. Production-readiness assessment.

Use implementation statuses:

* COMPLETED AND VERIFIED.
* IMPLEMENTED, TESTS INCOMPLETE.
* PARTIALLY IMPLEMENTED.
* BLOCKED.
* NOT STARTED.

Recommend PHASE 06 — PRODUCTIVITY & LIFE + EDUCATION & KNOWLEDGE.
Do not start Phase 06 automatically.
Wait for founder authorization.
FINAL INSTRUCTION:
Build reusable infrastructure and defensive security technology.
Do not create fake cloud resources.
Do not expose secrets.
Do not perform destructive external operations without approval.
Do not claim the company operates physical infrastructure it merely rents.
Inspect, implement, test and document each subphase.
Finish with the complete Phase 05 report.
DO NOT BEGIN PHASE 06 WITHOUT EXPLICIT AUTHORIZATION.
