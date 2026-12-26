# India Live Tracking System — Security Specification

## Core Data Invariants
1. **Global Default-Deny**: All Firestore paths are denied by default unless matched explicitly.
2. **Identity & Privilege Isolation**: Users cannot self-assign `admin` or `super_admin` roles on profile creation or escalate their own role on update. Only the verified initial Super Admin (`akshatsharma8807@gmail.com` with `email_verified == true`) or an existing verified Super Admin can change roles.
3. **PII Protection**: User email and Indian mobile numbers (`+91`) are strictly readable only by the owning user or verified Admins/Super Admins.
4. **Device & Geofence Ownership**: Every device and geofence binds to `ownerId == request.auth.uid` on create and keeps `ownerId` and `createdAt` immutable.
5. **India Bounds & Format Validation**: Indian PIN codes validate `^[1-9][0-9]{5}$`, phones validate `^\+91[0-9]{10}$`, geofence coordinates validate India bounding box (`6..38` lat, `67..98` lng).
6. **Immutable Audit Logs**: Client `update` operations on `/auditLogs` are unconditionally denied.
7. **Server Timestamps**: All `createdAt` and `updatedAt` fields must equal `request.time`.

## Red Team Checks Verified
- Shadow/ghost field injection blocked by `keys().hasOnly(...)` on create and `affectedKeys().hasOnly(...)` on update.
- Unverified email spoofing blocked by `request.auth.token.email_verified == true`.
- Blanket `list` queries blocked by evaluating `resource.data.ownerId` / `resource.data.uid` / `resource.data.actorUid` or `isAdmin()`.
- Terminal alert state lock prevents non-admins from reopening `resolved` alerts.
- ID poisoning blocked by `isValidId()` regex + length guard on all single-document operations.
