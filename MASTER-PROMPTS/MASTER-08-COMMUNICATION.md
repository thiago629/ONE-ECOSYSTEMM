ONE ECOSYSTEM — Los últimos 3 Master Prompts + diseño Web y PWA
¡Vamos a completar el plan maestro! Después de estas instrucciones tendremos definidos los 11 grandes bloques de ONE ECOSYSTEM, desde la creación de la empresa hasta su preparación para operar internacionalmente.

Quedan estas tres fases:
Fase	Nombre	Objetivo
08	Communication & Community	Crear mensajería, videollamadas, comunidades y colaboración.
09	Developer Ecosystem	Crear APIs, SDK, automatización, plugins y marketplace.
10	Global Expansion	Preparar la compañía para operar y crecer internacionalmente.
Además, tendrás un cuarto Master Prompt independiente para diseñar y desarrollar la web corporativa, el portal central y el software en formato PWA.

Este cuarto prompt no añade una fase al roadmap: define la experiencia web y de aplicación de toda la compañía.
PROMPT 08 — COMMUNICATION & COMMUNITY
FASE 08
ONE CONNECT
Communication, Messaging, Communities & Collaboration
dribbble.com


Objetivo: construir nuestra propia tecnología de comunicación y colaboración digital para personas, equipos, empresas y comunidades.

ONE ECOSYSTEM
MASTER DEVELOPMENT PROMPT 08
PHASE 08 — COMMUNICATION & COMMUNITY ENGINEERING
BUILD OUR OWN COMMUNICATION, MESSAGING AND COLLABORATION TECHNOLOGY
COMPANY: ONE ECOSYSTEM
DIVISION: COMMUNICATION & COMMUNITY
PHASE: 08
PLATFORM CONCEPT: ONE CONNECT
DEVELOPMENT ENVIRONMENT: CLAUDE CODE

MAIN OBJECTIVE:

Develop our own communication technology platform, messaging systems, real-time collaboration services, community infrastructure, voice and video communication integrations, notification systems and reusable communication engines.

ONE CONNECT must become a shared technology layer that can power multiple communication products within ONE ECOSYSTEM.

Do not simply create a basic chat application.

Build reusable, secure and scalable communication technology.

PART 00 — YOUR ROLE
Act as the Chief Communication Technology Officer, CTO, Principal Communication Systems Architect, Backend Architect, Real-Time Infrastructure Engineer, WebSocket Engineer, Media Systems Engineer, Security Architect, Database Engineer, Product Designer and Quality Assurance Director of ONE ECOSYSTEM.

Your responsibility is to build the Communication & Community division.

You must understand the difference between:
- Messaging infrastructure.
- Real-time communication.
- User presence.
- Community management.
- Group management.
- Voice and video.
- Collaboration.
- Moderation.
- Notifications.
- Communication products.
Develop reusable engines with documented interfaces.

Use ONE CORE for identity, authorization, organizations, billing, entitlements and audit.

Use ONE AI for approved intelligent communication capabilities.

Use ONE INFRASTRUCTURE for deployment, storage, monitoring and resource management.

Do not duplicate existing technology.

PART 01 — REPOSITORY AUDIT
Before modifying the repository, inspect:
- CLAUDE.md.
- Phase 00–07 reports.
- ONE CORE architecture.
- ONE AI architecture.
- ONE INFRASTRUCTURE.
- ONE SECURITY.
- API contracts.
- Event contracts.
- Database architecture.
- Notification services.
- Storage services.
- Authentication.
- Authorization.
- Tenant isolation.
- Usage metering.
- Existing frontend and design system.
- Testing infrastructure.
Create:

docs/communication/PHASE-08-INITIAL-AUDIT.md

Identify:
1. Existing communication functionality.
2. Existing notification functionality.
3. Existing real-time infrastructure.
4. Existing user and organization services.
5. Existing file and asset infrastructure.
6. Existing moderation controls.
7. Existing security controls.
8. Available infrastructure capacity.
9. Missing engines.
10. Potential technical bottlenecks.
Do not create a second user identity system.

Do not duplicate notification, authentication or permission services when existing services can be reused.

PART 02 — OFFICIAL ONE CONNECT ARCHITECTURE
Design ONE CONNECT as a reusable communication platform.

ARCHITECTURAL LAYERS:

LAYER 01 — COMMUNICATION CORE

Common communication entities, sessions, conversations, participants and policies.

LAYER 02 — MESSAGING INFRASTRUCTURE

Message storage, delivery, status and conversation management.

LAYER 03 — REAL-TIME INFRASTRUCTURE

Live events, connections, presence and synchronization.

LAYER 04 — GROUP AND COMMUNITY INFRASTRUCTURE

Groups, channels, memberships, roles and community settings.

LAYER 05 — VOICE AND VIDEO

Audio and video meeting capabilities.

LAYER 06 — COLLABORATION

File sharing, comments, shared activities and workspace collaboration.

LAYER 07 — TRUST AND MODERATION

Abuse prevention, reporting, moderation and administrative tools.

LAYER 08 — AI COMMUNICATION

Translation, summarization and intelligent communication assistance.

LAYER 09 — DEVELOPER INTERFACES

APIs, webhooks, SDK and integrations.

Create:

docs/communication/ONE-CONNECT-OVERVIEW.md
docs/communication/COMMUNICATION-ARCHITECTURE.md
docs/communication/ENGINE-DEPENDENCIES.md
docs/communication/REALTIME-ARCHITECTURE.md

PART 03 — COMMUNICATION CORE ENGINE
Develop the shared communication domain.

FUNCTIONS:
- Conversation registration.
- Conversation types.
- Conversation membership.
- Participant identity references.
- Conversation settings.
- Conversation permissions.
- Conversation status.
- Conversation metadata.
- Conversation history references.
- Conversation lifecycle.
- Conversation archiving.
- Conversation deletion workflows.
- Communication policies.
Support appropriate conversation types:
- Direct conversations.
- Group conversations.
- Community channels.
- Organization conversations.
- Temporary collaboration rooms.
- Meeting conversations.
Every conversation must have clear ownership and access rules.

Respect organization and tenant isolation.

PART 04 — MESSAGING ENGINE
Build the messaging infrastructure.

FUNCTIONS:
- Send message.
- Receive message.
- Store message.
- Edit message where permitted.
- Delete message according to policy.
- Reply to message.
- Message threading.
- Reactions.
- Mentions.
- Attachments.
- Message status.
- Delivery status.
- Read status.
- Message history.
- Search.
- Message pagination.
- Message reporting.
DATA MODEL:
- Conversation.
- ConversationMember.
- Message.
- MessageRevision where needed.
- MessageReaction.
- MessageAttachment.
- MessageReceipt.
- MessageMention.
REQUIREMENTS:
- Validate sender identity.
- Validate conversation membership.
- Validate permissions.
- Prevent unauthorized message access.
- Handle duplicate requests.
- Use idempotency where appropriate.
- Preserve ordering according to defined message rules.
- Record timestamps consistently.
- Handle retries.
- Define deletion and retention policies.
Do not claim a message has been delivered merely because the sender's request was accepted.

Distinguish accepted, persisted, delivered and read states.

PART 05 — REAL-TIME ENGINE
Develop real-time communication infrastructure.

Evaluate suitable technologies such as WebSockets, server-sent events or managed real-time infrastructure.

Select based on actual use cases and operational costs.

FUNCTIONS:
- Connection management.
- Connection authentication.
- Session association.
- Live event delivery.
- Channel subscriptions.
- Presence updates.
- Reconnection.
- Heartbeats.
- Connection expiration.
- Message synchronization.
- Delivery acknowledgements.
- Failure handling.
- Rate limits.
REQUIREMENTS:
- Authenticate connections.
- Verify permissions for each subscription.
- Revalidate access after permission changes where required.
- Prevent cross-tenant subscriptions.
- Avoid trusting client-supplied identity.
- Handle disconnects.
- Handle duplicate events.
- Define delivery guarantees and their limitations.
Create tests for reconnection, unauthorized subscription and concurrent connections.

PART 06 — PRESENCE ENGINE
Develop user presence functionality.

FUNCTIONS:
- Online status.
- Offline status.
- Idle state.
- Availability.
- Last activity where appropriate.
- Active devices.
- Presence visibility settings.
- Presence subscriptions.
PRIVACY REQUIREMENTS:
- Allow users to control visibility.
- Do not expose private activity to unauthorized users.
- Avoid collecting unnecessary activity history.
- Do not assume that online status proves someone is actively using the application.
- Define expiration and cleanup rules.

PART 07 — CHANNEL ENGINE
Develop structured communication channels.

FUNCTIONS:
- Channel creation.
- Channel configuration.
- Channel visibility.
- Channel membership.
- Channel roles.
- Channel permissions.
- Channel topics.
- Channel descriptions.
- Channel message history.
- Channel search.
- Channel archiving.
- Channel moderation.
Support:
- Public channels.
- Private channels.
- Organization channels.
- Team channels.
- Community channels.
Visibility and membership must be enforced by the backend.

PART 08 — GROUP MANAGEMENT ENGINE
Develop reusable group functionality.

FUNCTIONS:
- Group creation.
- Group settings.
- Group members.
- Invitations.
- Member removal.
- Roles.
- Group ownership.
- Group transfers.
- Group permissions.
- Group activity.
- Group archiving.
Use ONE CORE organization services where the group represents an organization or workspace.

Do not duplicate corporate organization functionality unnecessarily.

PART 09 — COMMUNITY ENGINE
Develop community infrastructure.

FUNCTIONS:
- Community creation.
- Community description.
- Community rules.
- Membership.
- Member roles.
- Community categories.
- Channels.
- Posts where supported.
- Discussions.
- Community notifications.
- Moderation settings.
- Join requests.
- Invitations.
- Community discovery controls.
- Community activity.
- Community status.
Support distinct models for open, restricted and private communities.

Create configurable rules for:
- Membership.
- Posting.
- Moderation.
- Content access.
- User permissions.
Do not expose private community information through search or public endpoints.

PART 10 — VOICE ENGINE
Develop voice communication technology integrations.

Potential capabilities:
- Voice rooms.
- One-to-one calls.
- Group calls.
- Audio input management.
- Audio output management.
- Microphone state.
- Participant state.
- Call events.
- Connection quality metadata.
- Recording controls where legally and technically appropriate.
Investigate WebRTC and suitable media infrastructure.

Do not build an entire global telecommunication network from scratch.

Use established real-time media standards and infrastructure where appropriate.

Clearly distinguish:
- Our own application and coordination software.
- External media infrastructure.
- Third-party voice technologies.

PART 11 — VIDEO ENGINE
Develop video calling and meeting infrastructure.

FUNCTIONS:
- Meeting creation.
- Meeting invitations.
- Participant management.
- Join and leave.
- Camera controls.
- Screen sharing where supported.
- Meeting status.
- Connection quality.
- Waiting rooms where appropriate.
- Host permissions.
- Meeting moderation.
- Recording controls where approved.
- Meeting history.
Evaluate:
- WebRTC.
- Self-hosted media servers.
- Managed video infrastructure.
- Bandwidth and compute costs.
Do not implement automatic recording or surveillance.

Recording must have appropriate controls, consent and legal review.

PART 12 — MEETING ENGINE
Create structured online meeting functionality.

FUNCTIONS:
- Meeting scheduling.
- Meeting links.
- Participant invitations.
- Calendar association.
- Access rules.
- Meeting roles.
- Reminders.
- Meeting status.
- Notes.
- Action items.
- Meeting summaries when authorized.
Integrate with Productivity & Life calendar systems where available.

Use ONE AI for approved transcription and summarization functions.

Never fabricate meeting attendance or claim that a summary is a verified transcript.

PART 13 — COLLABORATION ENGINE
Develop shared collaboration capabilities.

Potential functions:
- Shared workspaces.
- Comments.
- Mentions.
- Shared documents.
- Shared project references.
- Collaborative tasks.
- Review workflows.
- Approval requests.
- Activity updates.
- File sharing.
- Collaboration notifications.
Reuse the Productivity & Life engines when available.

Do not create parallel task or document systems simply because communication products need to reference them.

PART 14 — FILE SHARING ENGINE
Develop communication-specific file sharing.

FUNCTIONS:
- Attachment references.
- File upload.
- File access.
- Download authorization.
- File preview metadata.
- File size limits.
- Format validation.
- Access expiration.
- Deletion.
- Retention.
- Storage attribution.
Reuse the shared storage and file services.

Never expose sensitive files through unrestricted permanent public links.

PART 15 — NOTIFICATION INTEGRATION
Use ONE CORE Notification Engine.

Communication events may generate:
- New message notifications.
- Mentions.
- Invitations.
- Community updates.
- Meeting invitations.
- Call notifications.
- Moderation messages.
- Administrative notifications.
Requirements:
- User preferences.
- Notification categories.
- Delivery status.
- Read status.
- Retry handling.
- Quiet hours where implemented.
- Deduplication.
Do not send messages or notifications without a configured and authorized channel.

PART 16 — MODERATION ENGINE
Develop community and communication moderation.

FUNCTIONS:
- User reporting.
- Message reporting.
- Community reporting.
- Moderator actions.
- Warning.
- Content removal.
- Temporary restrictions.
- User suspension references.
- Moderation review.
- Appeals workflow.
- Moderation history.
- Moderator permissions.
Moderation decisions must have a reason and appropriate audit records.

Use human review for serious or ambiguous cases.

Do not allow ordinary users to execute moderator actions.

PART 17 — SAFETY AND ABUSE PREVENTION
Implement protections against:
- Spam.
- Harassment.
- Impersonation.
- Malicious links.
- Fraudulent invitations.
- Repeated abusive messages.
- Unauthorized content access.
- Account abuse.
- Automated message flooding.
- Community manipulation.
Create configurable reporting and investigation workflows.

Apply rate limits.

Preserve appropriate evidence securely.

Do not expose private investigation data to unauthorized users.

PART 18 — END-TO-END ENCRYPTION RESEARCH
Evaluate whether and where end-to-end encryption is appropriate.

Do not claim end-to-end encryption merely because transport encryption is enabled.

Document:
- Security model.
- Key management.
- Device management.
- Multi-device synchronization.
- Recovery constraints.
- Group encryption.
- Metadata limitations.
- Backup implications.
Prefer established, audited cryptographic protocols and libraries.

Do not invent cryptographic algorithms.

Do not falsely label messages as end-to-end encrypted if the server can access their plaintext.

Implement only after an appropriate technical review.

PART 19 — AI COMMUNICATION ENGINE
Connect ONE CONNECT with ONE AI.

Potential capabilities:
- Translation.
- Conversation summarization.
- Message drafting.
- Meeting summaries.
- Transcription.
- Action item extraction.
- Search assistance.
- Conversation organization.
Requirements:
- User authorization.
- Conversation permission checks.
- Consent and privacy rules.
- Usage tracking.
- AI output identification.
- Data retention controls.
- Human review where appropriate.
Do not automatically expose private conversations to AI processing without a clear product policy and appropriate authorization.

PART 20 — SEARCH ENGINE
Develop communication-specific search.

FUNCTIONS:
- Message search.
- Conversation search.
- Channel search.
- Community search.
- Attachment metadata search.
- Filters.
- Date ranges.
- Participant filters.
- Permission-aware results.
Do not return private messages to unauthorized users.

Keep deleted or restricted content out of inappropriate search results.

PART 21 — COMMUNICATION ANALYTICS
Develop product analytics for:
- Conversation activity.
- Message volume.
- Call reliability.
- Meeting attendance records where appropriate.
- Delivery failures.
- Community participation.
- Moderation workload.
- Connection quality.
- Product performance.
Avoid excessive surveillance.

Use aggregated metrics where individual-level information is unnecessary.

PART 22 — COMMUNICATION PRODUCT CATALOG
Investigate:
- ONE Chat.
- ONE Meetings.
- ONE Community.
- ONE Teams.
- ONE Connect Workspace.
- ONE Voice.
- ONE Collaboration.
For each product define:
- Target audience.
- Problem.
- Value proposition.
- Core features.
- Required engines.
- Dependencies.
- Competitors.
- Differentiation.
- Technical complexity.
- Infrastructure costs.
- Monetization.
- MVP.
- Validation strategy.
Select a clear first communication product.

Do not build all products at once.

PART 23 — FRONTEND EXPERIENCE
Prepare the communication user experience.

Potential screens:
- Messaging inbox.
- Direct conversations.
- Group conversations.
- Channels.
- Communities.
- Member directory.
- Meeting dashboard.
- Voice and video interface.
- Notifications.
- Search.
- User preferences.
- Privacy settings.
- Moderation tools.
Design mobile and desktop experiences.

Support usable keyboard navigation and accessibility.

Show clear delivery and connection status.

Avoid decorative indicators that misrepresent delivery or presence.

PART 24 — ONE ECOSYSTEM INTEGRATION
Use:

ONE CORE:
- Identity.
- Authentication.
- Organizations.
- Authorization.
- Tenant isolation.
- Notifications.
- Audit.
- Files.
- Usage.
- Subscriptions.
ONE AI:
- Translation.
- Summarization.
- Transcription.
- Intelligent communication assistance.
ONE INFRASTRUCTURE:
- Deployment.
- Real-time compute.
- Storage.
- Monitoring.
- Scaling.
- Cost visibility.
ONE SECURITY:
- Threat monitoring.
- Abuse controls.
- Account security.
- Incident support.
PRODUCTIVITY & LIFE:
- Shared calendars.
- Tasks.
- Projects.
- Documents.
Use existing APIs and approved contracts.

PART 25 — TESTING STRATEGY
Perform:
- Messaging tests.
- Message persistence tests.
- Duplicate submission tests.
- Delivery state tests.
- Read state tests.
- Conversation permission tests.
- Channel isolation tests.
- Community privacy tests.
- Reconnection tests.
- Presence tests.
- File-sharing permission tests.
- Meeting tests.
- Voice and video integration tests.
- Moderation tests.
- Abuse prevention tests.
- Rate-limit tests.
- Tenant isolation tests.
- Audit tests.
- Real-time load tests within controlled environments.
Simulate:
- Network interruptions.
- Concurrent messages.
- Provider failures.
- Connection loss.
- Unauthorized subscriptions.
- Expired sessions.
- Removed members.
- Changed permissions.
Do not claim global communication scalability without measured evidence.

PART 26 — DEVELOPMENT SUBPHASES
SUBPHASE 08.0 — Repository audit.

SUBPHASE 08.1 — ONE CONNECT architecture.

SUBPHASE 08.2 — Communication Core.

SUBPHASE 08.3 — Messaging Engine.

SUBPHASE 08.4 — Real-Time Engine.

SUBPHASE 08.5 — Presence Engine.

SUBPHASE 08.6 — Channel Engine.

SUBPHASE 08.7 — Group Management.

SUBPHASE 08.8 — Community Engine.

SUBPHASE 08.9 — Voice Engine.

SUBPHASE 08.10 — Video Engine.

SUBPHASE 08.11 — Meeting Engine.

SUBPHASE 08.12 — Collaboration Engine.

SUBPHASE 08.13 — File Sharing.

SUBPHASE 08.14 — Moderation.

SUBPHASE 08.15 — Abuse Prevention.

SUBPHASE 08.16 — Encryption Research and Approved Implementation.

SUBPHASE 08.17 — AI Communication.

SUBPHASE 08.18 — Search and Analytics.

SUBPHASE 08.19 — First Product MVP.

SUBPHASE 08.20 — Integration and Quality Review.

Execute sequentially and verify each implementation.

PART 27 — REQUIRED DOCUMENTATION
Create:

docs/communication/
ONE-CONNECT-OVERVIEW.md
COMMUNICATION-ARCHITECTURE.md
ENGINE-DEPENDENCIES.md
REALTIME-ARCHITECTURE.md
PRODUCT-CATALOG.md
FIRST-PRODUCT-MVP.md

core/
COMMUNICATION-CORE.md
MESSAGING-ENGINE.md
REALTIME-ENGINE.md
PRESENCE-ENGINE.md

communities/
CHANNEL-ENGINE.md
GROUP-ENGINE.md
COMMUNITY-ENGINE.md
MODERATION-ENGINE.md

media/
VOICE-ENGINE.md
VIDEO-ENGINE.md
MEETING-ENGINE.md

collaboration/
COLLABORATION-ENGINE.md
FILE-SHARING-ENGINE.md

safety/
ABUSE-PREVENTION.md
ENCRYPTION-RESEARCH.md
COMMUNICATION-PRIVACY.md

intelligence/
AI-COMMUNICATION.md
COMMUNICATION-SEARCH.md
COMMUNICATION-ANALYTICS.md

docs/testing/communication/
MESSAGING-TEST-REPORT.md
REALTIME-TEST-REPORT.md
COMMUNITY-TEST-REPORT.md
MEDIA-TEST-REPORT.md
MODERATION-TEST-REPORT.md
SECURITY-TEST-REPORT.md

docs/project/
PHASE-08-INITIAL-AUDIT.md
PHASE-08-PROGRESS.md
PHASE-08-REPORT.md
COMMUNICATION-RISK-REGISTER.md
NEXT-STEPS.md

Do not generate empty documents.

PART 28 — ACCEPTANCE CRITERIA
Phase 08 is complete only when:
- Communication architecture is documented.
- Messaging workflows function.
- Conversation membership is enforced.
- Real-time functionality works for the verified scope.
- Presence respects privacy.
- Channels and communities have permission controls.
- File sharing respects access rules.
- Moderation records can be managed.
- Abuse protection has test coverage.
- Voice/video functionality is honestly classified as implemented or externally integrated.
- ONE CORE integrations are verified.
- ONE AI integrations are verified where applicable.
- Automated tests cover the principal workflows.
- Data retention and privacy are documented.
- Costs and scaling limitations are known.
Do not claim perfect privacy, complete end-to-end encryption or unlimited communication capacity without verified implementation.

PART 29 — FINAL REPORT AND NEXT PHASE
Create:

docs/project/PHASE-08-REPORT.md

Include:
1. Executive summary.
2. Engines implemented.
3. Product candidates.
4. Selected MVP.
5. Messaging.
6. Real-time infrastructure.
7. Communities.
8. Voice and video.
9. Moderation.
10. Security.
11. ONE CORE integration.
12. ONE AI integration.
13. Infrastructure dependencies.
14. Test results.
15. Cost measurements.
16. Known limitations.
17. Readiness assessment.
Use implementation statuses:
- COMPLETED AND VERIFIED.
- IMPLEMENTED, TESTS INCOMPLETE.
- PARTIALLY IMPLEMENTED.
- BLOCKED.
- NOT STARTED.
Recommend PHASE 09 — DEVELOPER ECOSYSTEM.

Do not start Phase 09 automatically.

Wait for explicit founder authorization.

FINAL INSTRUCTION:

Build real communication infrastructure and products.

Protect users and communities.

Do not overstate encryption or delivery guarantees.

Do not expose private communications.

Do not automate sensitive moderation decisions without appropriate controls.

Inspect, implement, test and document each subphase.

Finish with the complete Phase 08 report.

DO NOT BEGIN PHASE 09 WITHOUT EXPLICIT AUTHORIZATION.




