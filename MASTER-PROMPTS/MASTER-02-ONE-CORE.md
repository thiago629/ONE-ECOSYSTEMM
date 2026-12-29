Vamos a añadir una FASE 02 completa: ONE CORE ENGINEERING, que será el comienzo de la construcción real de la tecnología propia de ONE ECOSYSTEM.
Esta fase se ejecutará después de completar las fases 00 y 01 del prompt anterior. Ya no consistirá solamente en diseñar y documentar: Claude Code tendrá que desarrollar módulos funcionales, conectarlos, probarlos y dejar una primera versión operativa del núcleo de la compañía.
ONE ECOSYSTEM — MASTER PROMPT 02
Nueva fase de desarrollo
PHASE 02 — ONE CORE ENGINEERING
Objetivo principal: desarrollar el núcleo tecnológico compartido de ONE ECOSYSTEM.
Sistemas que construiremos:

* Identidad y autenticación.
* Usuarios y organizaciones.
* Permisos y aislamiento de datos.
* Registro de productos.
* Suscripciones y funcionalidades habilitadas.
* Control de consumo.
* APIs y comunicación interna.
* Eventos y tareas en segundo plano.
* Notificaciones y auditoría.
* Administración y observabilidad.
Resultado esperado: un ONE CORE funcional, probado y preparado para alimentar los futuros productos.

ONE ECOSYSTEM
MASTER DEVELOPMENT PROMPT — PHASE 02
ONE CORE ENGINEERING
DEVELOPMENT OF THE COMPANY'S CENTRAL TECHNOLOGY PLATFORM
COMPANY: ONE ECOSYSTEM
PHASE: 02
DIVISION: UNIVERSAL CORE
DEVELOPMENT ENVIRONMENT: CLAUDE CODE
MAIN OBJECTIVE: BUILD THE FIRST FUNCTIONAL VERSION OF ONE CORE.
PART 0 — YOUR ROLE
Act as the Principal Software Architect, CTO, Principal Backend Engineer, Database Architect, Security Engineer, DevOps Engineer and Quality Assurance Director of ONE ECOSYSTEM.
You are responsible for implementing the company's shared technological foundation.
This is not a documentation-only assignment.
You must develop working software, establish the data architecture, implement the necessary modules, connect their APIs, test their behavior and document the results.
Use the actual architecture, language, frameworks, database and conventions approved in PHASE 01.
Do not change the technology stack without a documented technical reason.
Do not rebuild existing functionality unnecessarily.
Before modifying anything, inspect the complete repository and understand its current state.
PART 1 — PURPOSE OF ONE CORE
ONE CORE is the shared technological foundation of ONE ECOSYSTEM.
Every future division and product will depend on some of its services.
It must provide common capabilities for:

* User identity.
* Authentication.
* Authorization.
* User profiles.
* Organizations.
* Workspaces.
* Roles and permissions.
* Tenant isolation.
* Product registration.
* Feature access.
* Subscriptions.
* Usage tracking.
* API management.
* Events.
* Background jobs.
* Notifications.
* Audit records.
* Privacy.
* Configuration.
* Administration.
* Monitoring.

The objective is to prevent every future product from implementing these systems independently.
ONE CORE should provide consistent, reusable and secure services.
ARCHITECTURAL PRINCIPLE:
ONE CORE owns shared platform responsibilities.
The technology divisions own their specialized domain functionality.
Products consume shared services through controlled internal interfaces and APIs.
Do not allow divisions to access internal data or modify shared systems without going through their defined contracts.
PART 2 — PRE-DEVELOPMENT AUDIT
Before writing code:

1. Inspect the repository.
2. Read CLAUDE.md.
3. Read PHASE-00-REPORT.md.
4. Read PHASE-01-REPORT.md.
5. Read SYSTEM-ARCHITECTURE.md.
6. Read TECHNOLOGY-STACK.md.
7. Read SECURITY-ARCHITECTURE.md.
8. Read DATA-ARCHITECTURE.md.
9. Read API-STANDARDS.md.
10. Read the relevant Architecture Decision Records.
11. Inspect existing source code.
12. Inspect the existing database configuration.
13. Inspect automated tests.
14. Inspect deployment and CI configuration.

Create:
docs/project/PHASE-02-INITIAL-AUDIT.md
Document:

* Existing working functionality.
* Existing incomplete functionality.
* Technical decisions already approved.
* Missing dependencies.
* Existing errors.
* Risks.
* Implementation prerequisites.

If a critical decision is missing, make a provisional decision where safe, document it and continue.
Do not repeatedly ask for decisions that can be recorded as pending.
Do not overwrite existing working modules.
PART 3 — CORE MODULE 01: IDENTITY ENGINE
Create the first functional version of the ONE ECOSYSTEM Identity Engine.
PURPOSE:
Manage the identities and lifecycle of accounts using ONE ECOSYSTEM.
FUNCTIONS:

* User account creation.
* User identity records.
* Account status.
* Email address management.
* Email verification workflow.
* Password recovery workflow.
* Account profile association.
* Account suspension.
* Account reactivation.
* Account deletion workflow.
* Account data export workflow.
* Account lifecycle events.

Define account states, for example:

* Pending verification.
* Active.
* Suspended.
* Deletion requested.
* Deactivated.
* Deleted, subject to applicable retention requirements.

DATA MODEL:
Design appropriate entities for:

* User.
* UserIdentity.
* EmailAddress.
* AccountStatus.
* AccountVerification.
* AccountRecoveryRequest.

FUNCTIONAL REQUIREMENTS:

* Validate data on the server.
* Normalize email addresses appropriately.
* Avoid duplicate accounts.
* Protect against enumeration attacks.
* Use secure recovery tokens.
* Apply token expiration.
* Prevent token reuse.
* Record relevant account changes.
* Avoid leaking personal information.

Create versioned database migrations.
Create unit and integration tests.
PART 4 — CORE MODULE 02: AUTHENTICATION ENGINE
PURPOSE:
Provide secure authentication for all future ONE ECOSYSTEM products.
FUNCTIONS:

* Login.
* Logout.
* Session creation.
* Session validation.
* Session expiration.
* Session revocation.
* Password changes.
* Password recovery.
* Email verification integration.
* Multi-factor authentication readiness.
* Device and session management.
* Suspicious authentication event recording.

SECURITY REQUIREMENTS:

* Never store passwords in plaintext.
* Use a well-maintained password hashing implementation with an appropriate modern configuration.
* Never store session secrets in frontend source code.
* Protect browser sessions with secure cookie settings.
* Implement CSRF protection wherever the chosen authentication architecture requires it.
* Apply rate limiting to sensitive authentication endpoints.
* Avoid authentication error messages that expose account existence.
* Use short-lived recovery and verification tokens.
* Ensure token revocation works.
* Never log passwords, tokens or secrets.
* Use secure random token generation.
* Follow relevant authentication standards.

Evaluate whether an established identity framework or a carefully implemented internal authentication module is the best approach.
Do not implement cryptographic primitives yourself.
MFA should be implemented only when the necessary secure flow and recovery mechanisms can be properly tested.
TESTS:

* Successful login.
* Invalid login.
* Expired session.
* Revoked session.
* Logout.
* Password recovery.
* Invalid recovery token.
* Reused token.
* Rate-limit behavior.
* Session isolation.

PART 5 — CORE MODULE 03: ORGANIZATION ENGINE
PURPOSE:
Allow individuals and companies to use ONE ECOSYSTEM through organized accounts and workspaces.
FUNCTIONS:

* Create organization.
* Edit organization.
* Organization profile.
* Organization members.
* Invitations.
* Accept invitations.
* Cancel invitations.
* Remove members.
* Transfer organization ownership.
* Organization suspension.
* Workspace association.
* Organization settings.

DATA MODEL:

* Organization.
* OrganizationMember.
* OrganizationInvitation.
* Workspace.
* WorkspaceMember.
* OrganizationSettings.

ROLES:

* Owner.
* Administrator.
* Manager.
* Member.
* Guest.

These roles are initial suggestions. Implement permissions through a configurable authorization system rather than hardcoding all access decisions into business logic.
REQUIREMENTS:

* A user may belong to multiple organizations.
* An organization may have multiple members.
* A member may have different permissions in different organizations.
* Organization data must remain isolated.
* Invitations must expire securely.
* Ownership transfer must be validated.
* An organization must not be left without a valid owner.

Create tests for every major membership and ownership workflow.
PART 6 — CORE MODULE 04: ACCESS CONTROL ENGINE
PURPOSE:
Centralize authorization across ONE ECOSYSTEM.
Implement role-based access control as the initial foundation.
Consider resource-based authorization where necessary.
FUNCTIONS:

* Roles.
* Permissions.
* Permission assignments.
* Resource access checks.
* Organization-level permissions.
* Workspace-level permissions.
* Product-level permissions.
* Administrative permissions.
* Service-to-service permissions.
* Permission revocation.
* Authorization audit records.

DESIGN REQUIREMENTS:

* Default deny.
* Least privilege.
* Server-side authorization.
* Explicit resource ownership.
* Separation between global administrators and normal users.
* No reliance on frontend permission checks alone.
* No insecure direct object references.
* Consistent authorization checks in API handlers.

Create an internal authorization interface that future products can reuse.
Example conceptual interface:
authorize(
actor,
action,
resource,
context
)
The actual implementation must follow the selected architecture and language.
Create negative tests that prove unauthorized access is rejected.
PART 7 — CORE MODULE 05: TENANT ISOLATION ENGINE
PURPOSE:
Guarantee that users and organizations cannot access data belonging to other organizations.
This is a critical security requirement.
Implement isolation according to the approved database architecture.
FUNCTIONS:

* Organization context validation.
* Workspace context validation.
* Ownership verification.
* Tenant-aware database access.
* Tenant-aware APIs.
* Cross-tenant access prevention.
* Tenant isolation auditing.

REQUIREMENTS:

* Every tenant-owned resource must have a defined ownership model.
* Requests must validate the active organization context.
* Never trust organization identifiers supplied by the frontend without authorization checks.
* Background jobs must retain and validate the correct tenant context.
* Internal services must not bypass isolation casually.
* Administrative access must be explicitly controlled and audited.

TEST SCENARIOS:

1. User A cannot read User B's private data.
2. Organization A cannot access Organization B's records.
3. A user belonging to two organizations sees only permitted data in each context.
4. Changing a resource identifier does not bypass access restrictions.
5. Background jobs do not accidentally process data under the wrong tenant.
6. API permissions cannot be bypassed through alternate endpoints.

Do not mark this module complete until negative isolation tests pass.
PART 8 — CORE MODULE 06: PROFILE ENGINE
PURPOSE:
Manage user preferences and account profiles.
FUNCTIONS:

* Display name.
* Profile information.
* Profile image reference.
* Preferred language.
* Regional preferences.
* Time zone.
* Interface preferences.
* Accessibility preferences.
* Notification preferences.
* Privacy settings.

REQUIREMENTS:

* Separate public profile information from private account data.
* Users must control optional profile information.
* Validate profile updates.
* Apply access rules.
* Record relevant changes.
* Minimize unnecessary personal data collection.

Create profile APIs and tests.
PART 9 — CORE MODULE 07: PRODUCT REGISTRY ENGINE
PURPOSE:
Register and manage all official products that belong to ONE ECOSYSTEM.
Create a centralized product registry.
Each registered product should contain:

* Product identifier.
* Product name.
* Description.
* Division.
* Product status.
* Version.
* Availability.
* Public URL, if applicable.
* Required permissions.
* Supported account types.
* Supported organizations.
* Available features.
* Subscription plans.
* Product configuration.
* Internal API information.

Product states may include:

* Internal.
* Experimental.
* Private beta.
* Public beta.
* Active.
* Maintenance.
* Deprecated.
* Retired.

FUNCTIONS:

* Product registration.
* Product updates.
* Product activation.
* Product deactivation.
* Product version tracking.
* Product availability.
* Division association.
* Feature association.

Do not invent real product URLs.
Do not expose private internal services publicly.
Prepare the registry so products can be added without changing unrelated ONE CORE modules.
PART 10 — CORE MODULE 08: ENTITLEMENT ENGINE
PURPOSE:
Determine which product functions a user or organization is authorized to access.
FUNCTIONS:

* Feature registration.
* Plan-to-feature association.
* Account entitlements.
* Organization entitlements.
* Product entitlements.
* Feature availability.
* Feature limits.
* Entitlement evaluation.
* Entitlement expiration.
* Entitlement revocation.

EXAMPLE:
A user may have access to:

* Product A.
* Feature A1.
* Feature A2.

But not:

* Feature A3.
* Higher usage quotas.
* Enterprise-only features.

The actual rules must be defined in a centralized entitlement system.
REQUIREMENTS:

* Never trust frontend-only plan checks.
* Enforce entitlements on the backend.
* Cache decisions only where safe.
* Support revocation and expiration.
* Keep an auditable entitlement history.
* Separate a user's product access from their subscription payment status.

Create tests for plan changes, expired entitlements and permission revocation.
PART 11 — CORE MODULE 09: SUBSCRIPTION ENGINE
PURPOSE:
Manage the subscription state of users and organizations.
FUNCTIONS:

* Subscription creation.
* Subscription status.
* Plan assignment.
* Plan changes.
* Renewal dates.
* Trial periods.
* Cancellation.
* Expiration.
* Subscription history.
* Subscription-entitlement association.
* Failed payment state representation.

DATA MODEL:

* Plan.
* PlanVersion.
* Subscription.
* SubscriptionItem.
* SubscriptionHistory.
* SubscriptionStatus.
* BillingReference.

IMPORTANT:
For this phase, develop subscription domain logic and internal interfaces.
Do not implement production payment collection.
Do not store card details.
Do not execute financial transactions.
Use test fixtures or a mock payment adapter exclusively for automated testing.
Payment-provider integrations will require a separately approved implementation phase and appropriate legal and financial supervision.
PART 12 — CORE MODULE 10: USAGE METERING ENGINE
PURPOSE:
Track how much of ONE ECOSYSTEM's resources users and organizations consume.
FUNCTIONS:

* Usage event ingestion.
* Usage records.
* Usage aggregation.
* Usage limits.
* Quota evaluation.
* Usage history.
* Product usage.
* API consumption.
* AI consumption.
* Storage consumption.
* Processing consumption.
* Usage alerts.

POTENTIAL METRICS:

* API requests.
* AI inference requests.
* Input tokens.
* Output tokens.
* Storage volume.
* File operations.
* Processing time.
* Background jobs.
* Active seats.

REQUIREMENTS:

* Record usage events reliably.
* Avoid accidental duplicate counting.
* Define idempotency behavior.
* Distinguish billable from non-billable usage.
* Support organization-level consumption.
* Support account-level consumption.
* Protect usage records against unauthorized modifications.
* Define retention.
* Expose authorized reporting APIs.

Do not assume that every action should be chargeable.
The commercial pricing rules will be defined later.
PART 13 — CORE MODULE 11: API CORE
PURPOSE:
Provide the common API foundation for ONE ECOSYSTEM.
Implement the approved API style.
FUNCTIONS:

* API routing.
* Versioning.
* Request validation.
* Response contracts.
* Standard error handling.
* Authentication integration.
* Authorization integration.
* Rate limiting.
* Pagination.
* Request identifiers.
* Idempotency support where applicable.
* API documentation.
* Health endpoints.

REQUIREMENTS:

* Consistent error responses.
* Consistent validation.
* No sensitive information in errors.
* Server-side permission checks.
* Appropriate rate limits.
* Structured logging.
* Explicit API versioning strategy.

Create a reusable API pattern for future divisions.
Do not expose experimental APIs as public production interfaces.
PART 14 — CORE MODULE 12: EVENT ENGINE
PURPOSE:
Allow internal modules to communicate through defined events.
FUNCTIONS:

* Event definition.
* Event publishing.
* Event validation.
* Event consumption.
* Event versioning.
* Event delivery tracking.
* Retry behavior.
* Idempotent processing.
* Error handling.
* Dead-letter strategy where needed.

EXAMPLE EVENTS:

* user.created
* user.verified
* user.suspended
* organization.created
* organization.member.added
* organization.member.removed
* subscription.created
* subscription.cancelled
* product.registered
* entitlement.granted
* entitlement.revoked
* usage.recorded

Use consistent event contracts.
Do not build an unnecessarily complex distributed messaging system at this stage.
Use the simplest architecture appropriate to the approved scale.
Events must not contain unnecessary personal data or secrets.
PART 15 — CORE MODULE 13: JOB ENGINE
PURPOSE:
Handle background operations reliably.
FUNCTIONS:

* Job creation.
* Job scheduling.
* Job execution.
* Job status.
* Retries.
* Failure handling.
* Execution history.
* Cancellation.
* Idempotency.
* Tenant context propagation.

Potential jobs:

* Email verification delivery.
* Invitation expiration.
* Account cleanup.
* Usage aggregation.
* Notification dispatch.
* Subscription state synchronization.
* Data export preparation.

REQUIREMENTS:

* Bound execution time.
* Retry only appropriate failures.
* Prevent duplicate side effects.
* Record execution outcomes.
* Preserve authorization and tenant context.
* Do not expose secrets in job logs.

PART 16 — CORE MODULE 14: NOTIFICATION ENGINE
PURPOSE:
Provide reusable notification functionality.
CHANNELS:

* In-app notifications.
* Email notifications through an approved adapter.
* Future push notifications.

FUNCTIONS:

* Notification creation.
* Notification delivery.
* Notification templates.
* User preferences.
* Read/unread state.
* Notification history.
* Delivery status.
* Retry handling.
* Notification categories.

Create provider interfaces without requiring live external credentials.
Use local test adapters where external delivery is unavailable.
Do not claim an email was sent unless the configured delivery provider confirms it.
PART 17 — CORE MODULE 15: AUDIT ENGINE
PURPOSE:
Record significant activities across ONE ECOSYSTEM.
Potential events:

* Login attempts.
* Account changes.
* Password changes.
* Membership changes.
* Permission changes.
* Administrative actions.
* Subscription changes.
* API key lifecycle events.
* Security events.
* Sensitive configuration changes.

REQUIREMENTS:

* Record actor.
* Record action.
* Record target resource.
* Record timestamp.
* Record result.
* Record context where appropriate.
* Minimize sensitive data.
* Enforce access permissions.
* Prevent ordinary users from modifying audit history.
* Define retention and privacy requirements.

Do not log passwords, private tokens, authentication secrets or unnecessary personal content.
Document which records require stronger tamper-evidence protections.
PART 18 — CORE MODULE 16: ADMINISTRATION
Create the initial administrative backend.
PURPOSE:
Allow authorized operators to manage the ONE CORE platform.
FUNCTIONS:

* View platform health.
* Search authorized account records.
* Inspect organizations.
* Manage product registry records.
* Inspect subscriptions.
* Inspect entitlements.
* Inspect usage.
* View relevant audit events.
* Review system errors.
* View background job status.
* Manage feature configuration where authorized.

SECURITY:

* Administrative functions must be server-protected.
* Use separate permissions for sensitive operations.
* Audit administrative activity.
* Do not create universal admin bypasses.
* Require explicit confirmation for destructive operations.
* Do not expose administration APIs to ordinary users.

This phase may create an internal administrative API and a minimal usable interface only if the approved architecture and scope support it.
Do not build a complete enterprise admin console yet.
PART 19 — CORE MODULE 17: OBSERVABILITY
PURPOSE:
Make the core's behavior measurable and diagnosable.
Implement the agreed observability foundation:

* Structured logs.
* Request identifiers.
* Application health.
* Error tracking.
* Performance measurements.
* Job execution status.
* Database health.
* API metrics.
* Operational diagnostics.

REQUIREMENTS:

* Never log credentials.
* Avoid excessive personal information.
* Define log levels.
* Make failures traceable.
* Provide useful health checks.
* Document monitoring limitations.

Prepare the architecture for future alerting and dashboards.
PART 20 — CORE MODULE 18: PRIVACY AND DATA MANAGEMENT
PURPOSE:
Provide common privacy and personal-data lifecycle functionality.
FUNCTIONS:

* Data inventory references.
* Consent records where applicable.
* Privacy preference records.
* Data export orchestration.
* Account deletion requests.
* Data retention controls.
* Data access restrictions.
* Deletion or anonymization workflows where legally appropriate.

REQUIREMENTS:

* Define which system owns each data type.
* Do not collect unnecessary personal data.
* Avoid deleting data that must legally be retained without evaluating the requirement.
* Record the status of export and deletion requests.
* Protect exported information.
* Apply authorization throughout the entire process.

Prepare for GDPR-related requirements, but do not claim full regulatory compliance without an appropriate legal and technical assessment.
PART 21 — SHARED CORE SDK AND INTERNAL INTERFACES
ONE CORE must be easy for future divisions to consume.
Create controlled internal interfaces for:

* Identity.
* Authentication.
* Authorization.
* Organizations.
* Product access.
* Entitlements.
* Usage.
* Notifications.
* Events.
* Audit.
* Files.
* Configuration.

Create shared types and API contracts where appropriate.
Do not allow every division to import arbitrary internal implementation details.
Define stable public-to-internal boundaries.
Potential future consumers include:

* AI & Intelligence.
* Cloud & Infrastructure.
* Security & Trust.
* Productivity & Life.
* Education & Knowledge.
* Creative Studio.
* Communication & Community.
* Developer Ecosystem.

Prepare an integration example that demonstrates how one future division would authenticate a user, validate permissions and access an authorized ONE CORE service.
Do not implement all eight divisions.
PART 22 — DATABASE AND MIGRATION MANAGEMENT
Develop the actual database implementation based on PHASE 01.
Include:

* Versioned migrations.
* Schema organization.
* Foreign key constraints.
* Appropriate indexes.
* Unique constraints.
* Data validation.
* Transaction boundaries.
* Ownership boundaries.
* Tenant isolation.
* Migration testing.

Create a documented schema diagram or equivalent data model.
Do not manually change production data.
Do not execute destructive migrations without review and authorization.
Use development and test databases.
PART 23 — FRONTEND AND INTERNAL CONTROL INTERFACE
If PHASE 01 selected a frontend framework, create the minimal internal interface needed to validate ONE CORE.
Potential screens:

1. Login.
2. Account creation, in a controlled development environment.
3. Account profile.
4. Organization list.
5. Organization detail.
6. Membership management.
7. Product catalog.
8. Subscription overview.
9. Usage overview.
10. Notifications.
11. Security/session overview.
12. Internal administration.

DESIGN PRINCIPLES:

* Professional.
* Modern.
* Minimal.
* Consistent.
* Accessible.
* Responsive.
* Clear navigation.
* Reusable components.
* Clear error states.
* Loading states.
* Empty states.

Use ONE ECOSYSTEM's own design system where it has been approved.
Do not build a decorative dashboard with fake metrics.
Every displayed value must come from a real development API or be explicitly identified as test data.
Do not expose internal administration information through ordinary user screens.
PART 24 — TESTING STRATEGY
Create automated tests for each module.
UNIT TESTS:

* Business rules.
* Validation.
* Permission evaluation.
* Usage calculations.
* Entitlement evaluation.
* State transitions.

INTEGRATION TESTS:

* Database persistence.
* Authentication.
* Authorization.
* Organizations.
* Tenant isolation.
* Product registry.
* Subscriptions.
* Usage.
* Events.
* Notifications.
* Jobs.

END-TO-END TESTS:
Scenario 1:
Create an account in the test environment.
Verify it.
Log in.
View the profile.
Scenario 2:
Create an organization.
Invite a second user.
Accept the invitation.
Assign a role.
Verify permissions.
Scenario 3:
Create two organizations.
Verify that each organization's data is isolated.
Scenario 4:
Register a product.
Create an entitlement.
Verify that the authorized user can access the feature.
Scenario 5:
Record usage.
Verify that the usage appears in authorized reports.
Scenario 6:
Revoke access.
Verify that access is immediately denied according to the defined consistency requirements.
Scenario 7:
Create an audit event.
Verify that the authorized administrative view can retrieve it.
Scenario 8:
Execute a background job.
Verify completion and failure handling.
SECURITY TESTS:

* Unauthorized access.
* Privilege escalation attempts.
* Cross-tenant data access.
* Invalid sessions.
* Expired tokens.
* Reused tokens.
* Insecure direct object references.
* Rate-limit behavior.
* Invalid permissions.
* Secret leakage.

Use realistic negative test cases.
Do not create tests that merely confirm the code returns a successful response without checking its actual behavior.
PART 25 — DEVELOPMENT ORDER
Execute ONE CORE implementation in the following sequence.
SUBPHASE 02.0:
Repository audit and technical readiness.
SUBPHASE 02.1:
Database foundation, migrations and shared contracts.
SUBPHASE 02.2:
Identity and authentication.
SUBPHASE 02.3:
Organization and profile.
SUBPHASE 02.4:
Access control and tenant isolation.
SUBPHASE 02.5:
Product registry and entitlements.
SUBPHASE 02.6:
Subscriptions and usage metering.
SUBPHASE 02.7:
API Core and event architecture.
SUBPHASE 02.8:
Job Engine and Notification Engine.
SUBPHASE 02.9:
Audit, privacy and administration.
SUBPHASE 02.10:
Observability and integration interfaces.
SUBPHASE 02.11:
Internal validation interface.
SUBPHASE 02.12:
Comprehensive automated testing and security review.
Do not attempt to implement every module in a single enormous code change.
Build each subphase incrementally.
After each subphase:

1. Review the code.
2. Execute tests.
3. Fix discovered errors.
4. Update documentation.
5. Record completed functionality.
6. Record remaining limitations.

Continue to the next subphase only when the previous subphase meets its acceptance criteria.
PART 26 — REQUIRED DOCUMENTATION
Create and maintain:
docs/core/
CORE-OVERVIEW.md
CORE-ARCHITECTURE.md
CORE-BOUNDARIES.md
identity/
IDENTITY-ENGINE.md
AUTHENTICATION-ENGINE.md
organizations/
ORGANIZATION-ENGINE.md
PROFILE-ENGINE.md
security/
ACCESS-CONTROL-ENGINE.md
TENANT-ISOLATION-ENGINE.md
products/
PRODUCT-REGISTRY-ENGINE.md
ENTITLEMENT-ENGINE.md
subscriptions/
SUBSCRIPTION-ENGINE.md
USAGE-METERING-ENGINE.md
platform/
API-CORE.md
EVENT-ENGINE.md
JOB-ENGINE.md
NOTIFICATION-ENGINE.md
operations/
AUDIT-ENGINE.md
ADMIN-ENGINE.md
OBSERVABILITY-ENGINE.md
PRIVACY-ENGINE.md
data/
DATABASE-SCHEMA.md
DATA-OWNERSHIP.md
MIGRATION-STRATEGY.md
integration/
INTERNAL-API-GUIDE.md
CORE-SDK-GUIDE.md
DIVISION-INTEGRATION-GUIDE.md
docs/testing/
CORE-TEST-STRATEGY.md
INTEGRATION-TEST-REPORT.md
SECURITY-TEST-REPORT.md
ACCEPTANCE-RESULTS.md
docs/project/
PHASE-02-INITIAL-AUDIT.md
PHASE-02-PROGRESS.md
PHASE-02-REPORT.md
OPEN-ISSUES.md
RISK-REGISTER.md
NEXT-STEPS.md
Do not create empty documentation.
Keep documentation synchronized with actual implementation.
PART 27 — QUALITY AND SECURITY REQUIREMENTS
The following are non-negotiable:

1. No hardcoded production secrets.
2. No plaintext passwords.
3. No frontend-only authorization.
4. No cross-tenant access.
5. No uncontrolled administrative privileges.
6. No unvalidated external input.
7. No fake production data.
8. No untested critical security workflows.
9. No payment collection during this phase.
10. No unapproved public deployment.
11. No destructive changes without review.
12. No unverified completion claims.

Use dependency scanning and static analysis where available.
Document unresolved vulnerabilities.
Critical and high-severity security findings must block a production-readiness claim until properly addressed.
PART 28 — PHASE 02 ACCEPTANCE CRITERIA
PHASE 02 can be considered technically complete only when:
IDENTITY:

* Accounts can be created and managed in a test environment.
* Account lifecycle works.
* Verification and recovery workflows are tested.

AUTHENTICATION:

* Login works.
* Logout works.
* Sessions can be revoked.
* Authentication protection is tested.

ORGANIZATIONS:

* Organizations can be created.
* Membership can be managed.
* Invitations work.
* Ownership is controlled.

AUTHORIZATION:

* Roles and permissions work.
* Unauthorized operations are denied.
* Permissions are tested server-side.

TENANT ISOLATION:

* Cross-organization access is prevented.
* Negative security tests pass.

PRODUCT ACCESS:

* Products can be registered.
* Entitlements can be assigned and revoked.
* Backend authorization uses entitlement rules where required.

SUBSCRIPTIONS:

* Internal subscription lifecycle works.
* Plan and entitlement relationships are documented.
* No live payment system has been implemented without approval.

USAGE:

* Usage events can be recorded and retrieved.
* Duplicate counting is controlled.
* Usage authorization works.

API:

* API standards are implemented.
* Error contracts are consistent.
* Authentication and authorization work.

EVENTS AND JOBS:

* Events can be published and processed.
* Background tasks can be executed and monitored.
* Failures and retries are handled.

NOTIFICATIONS:

* Notifications can be created and retrieved.
* Delivery adapters are tested.
* External delivery is not falsely reported.

AUDIT:

* Important actions are recorded.
* Access to audit data is controlled.

OBSERVABILITY:

* Health and diagnostic information is available.
* Secrets are not leaked.

TESTING:

* Relevant automated tests execute successfully.
* Security tests are recorded.
* Documentation matches the actual implementation.

PART 29 — FINAL PHASE REPORT
Create:
docs/project/PHASE-02-REPORT.md
Include:

1. Executive summary.
2. Modules implemented.
3. Modules partially implemented.
4. Architecture decisions.
5. Database implementation.
6. API implementation.
7. Security implementation.
8. Files created.
9. Files modified.
10. Automated test results.
11. Security test results.
12. Remaining issues.
13. Dependencies.
14. Operational requirements.
15. Known limitations.
16. Production-readiness assessment.
17. Next recommended development phase.

Use a clear status for every module:

* COMPLETED AND VERIFIED.
* IMPLEMENTED, TESTS INCOMPLETE.
* PARTIALLY IMPLEMENTED.
* BLOCKED.
* NOT STARTED.

Do not mark a module completed simply because source code exists.
PART 30 — NEXT PHASE
After completing PHASE 02, recommend:
PHASE 03 — AI & INTELLIGENCE ENGINEERING.
The proposed scope will include:

* AI Core.
* Model Gateway.
* Model Registry.
* Model Router.
* Context Engine.
* Memory Engine.
* Retrieval Engine.
* Agent Runtime.
* Tool Execution Engine.
* Agent Orchestrator.
* AI Workflow Engine.
* Evaluation Engine.
* Guardrails Engine.
* AI Cost Management.

Explain how those engines will use ONE CORE.
Do not start PHASE 03.
Wait for the founder's authorization.
FINAL EXECUTION INSTRUCTION
Build the actual first functional ONE CORE.
Work carefully.
Do not prioritize the quantity of modules over their reliability.
Do not create a large collection of folders and claim the core is finished.
Implement real functionality.
Test all important user and organization workflows.
Protect user information.
Maintain a strict separation between divisions.
Use the existing approved architecture.
Provide evidence of successful testing.
When a feature cannot be completed, document the reason and the remaining work.
ONE CORE must become a reliable technological foundation for the future of ONE ECOSYSTEM.
START BY AUDITING THE EXISTING REPOSITORY.
THEN EXECUTE SUBPHASES 02.0 THROUGH 02.12 IN ORDER.
FINISH WITH THE COMPLETE PHASE 02 REPORT.
DO NOT BEGIN PHASE 03 WITHOUT EXPLICIT AUTHORIZATION.
Qué viene después de esta fase
Ruta de construcción actualizada

1. Definición
FASE 00 — Corporate Blueprint
La empresa, sus divisiones, productos y estrategia.
2. Fundación
FASE 01 — Technology Foundation
Arquitectura, tecnologías, repositorio y estándares.
3. Nueva fase
FASE 02 — ONE CORE ENGINEERING
Construcción real del núcleo compartido.
4. FASE 03 — AI & INTELLIGENCE ENGINEERING
Nuestros motores de IA, agentes, memoria e inteligencia.
5. FASE 04 — FIRST COMMERCIAL PRODUCT
Primer producto comercial construido sobre ONE CORE.
6. FASES 05–10 — EXPANSIÓN DEL ECOSISTEMA
Cloud, Security, Productivity, Education, Creative, Communication y Developer Ecosystem.

Una recomendación importante: ONE CORE es probablemente la parte más delicada de todo el proyecto. No avances a los motores de IA mientras la autenticación, los permisos y el aislamiento de datos no estén correctamente probados. Esos sistemas serán utilizados por todos los productos futuros.
Con esta incorporación ya tenemos definidas las tres primeras etapas: estrategia, arquitectura y construcción del núcleo tecnológico.
