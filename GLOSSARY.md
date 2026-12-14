# Blog API

The shared vocabulary for the Blog API: who takes part, what they write, and who owns it.

## People

**User**:
An account that can log in and be recognised by the API.
_Avoid_: account, member

**Author**:
A **User** in the role of owning and shaping **Posts**.
_Avoid_: writer, blogger

**Commenter**:
Someone who leaves a **Comment** on a **Post**.
_Avoid_: respondent

**Reader**:
Anyone who reads **Published** **Posts** and their **Comments**; being a **Reader** needs no account.
_Avoid_: visitor, audience, public

## Writing

**Post**:
A piece of writing with a title and a body, owned by exactly one **Author**. A **Post** is a **Draft** or **Published**.
_Avoid_: article, entry, blog post

**Draft**:
A **Post** that is not **Published**. It is visible only to its **Author**.
_Avoid_: unpublished post, private post, WIP

**Published**:
The state of a **Post** that every **Reader** may see.
_Avoid_: public, live, released

**Comment**:
A response attached to a **Post**, written by a **Commenter**.
_Avoid_: reply, message, response

**Anonymous comment**:
A **Comment** left without a **User**, identified at most by a display name its writer chooses.
_Avoid_: guest comment, unregistered comment

## Ownership

**Ownership**:
The tie between a **User** and the content that User created — their **Posts** and their **Comments**. **Ownership** decides who may edit, publish, delete, or moderate.
_Avoid_: permission, rights, authorship
