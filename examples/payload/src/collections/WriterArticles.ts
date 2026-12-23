import type { CollectionConfig } from 'payload'

// Articles of the article agent: the state of each one from the suggested topics to the blog and what
// the agent needs to edit it later (topic, facts, texts with fact ids in the links). The article
// itself is an ordinary draft in Posts. Written only by the agent
// (src/ai/adapters/payload/writer), never by hand.

const readOnly = { readOnly: true }

export const WriterArticles: CollectionConfig = {
  slug: 'writer-articles',
  labels: { singular: 'AI article draft', plural: 'AI article drafts' },
  admin: {
    group: 'Blog',
    useAsTitle: 'title',
    defaultColumns: ['title', 'status', 'version', 'costUsd', 'updatedAt'],
    description:
      'Articles written by the agent. Publish or edit them with the buttons in Telegram, or open the post itself.',
  },
  defaultSort: '-updatedAt',
  access: {
    create: () => false,
    read: ({ req: { user } }) => Boolean(user),
    update: () => false,
    delete: ({ req: { user } }) => Boolean(user),
  },
  fields: [
    { name: 'title', type: 'text', required: true, admin: readOnly },
    { name: 'post', type: 'relationship', relationTo: 'posts', index: true, admin: readOnly },
    {
      // Only a cover the agent has put there: it may delete this file when the cover changes
      name: 'cover',
      type: 'upload',
      relationTo: 'media',
      admin: { ...readOnly, condition: (data) => Boolean(data?.cover) },
    },
    {
      name: 'remarks',
      label: 'Edits asked for',
      type: 'textarea',
      admin: { ...readOnly, condition: (data) => Boolean(data?.remarks) },
    },
    {
      type: 'collapsible',
      label: 'Working data',
      admin: { initCollapsed: true },
      fields: [
        { name: 'topics', label: 'Suggested topics', type: 'json', admin: readOnly },
        // Everything suggested so far, so that the next search brings something else
        { name: 'offered', type: 'json', admin: { hidden: true } },
        { name: 'topic', type: 'json', admin: readOnly },
        { name: 'facts', type: 'json', admin: readOnly },
        { name: 'english', type: 'json', admin: readOnly },
        { name: 'spanish', type: 'json', admin: readOnly },
        { name: 'spend', label: 'Costs by step', type: 'json', admin: readOnly },
      ],
    },

    // --- sidebar ---
    {
      name: 'status',
      type: 'select',
      required: true,
      defaultValue: 'review',
      index: true,
      options: [
        { label: 'Looking for topics', value: 'searching' },
        { label: 'Choose a topic in Telegram', value: 'topics' },
        { label: 'Waiting for your subject', value: 'subject' },
        { label: 'Waiting for your answer', value: 'answer' },
        { label: 'Being written', value: 'writing' },
        { label: 'Not wanted', value: 'dropped' },
        { label: 'Waiting for approval', value: 'review' },
        { label: 'Waiting for your edits', value: 'editing' },
        { label: 'Waiting for your photo', value: 'photo' },
        { label: 'Being edited', value: 'revising' },
        { label: 'Published', value: 'published' },
      ],
      admin: { position: 'sidebar', ...readOnly },
    },
    {
      // Each button carries the version it was sent with: a button under an old message must
      // not publish a text the owner has not seen
      name: 'version',
      type: 'number',
      required: true,
      defaultValue: 1,
      admin: { position: 'sidebar', ...readOnly },
    },
    {
      name: 'costUsd',
      label: 'Cost, USD',
      type: 'number',
      defaultValue: 0,
      admin: { position: 'sidebar', ...readOnly },
    },
    {
      name: 'error',
      type: 'textarea',
      admin: { position: 'sidebar', ...readOnly, condition: (data) => Boolean(data?.error) },
    },
    {
      // The moment of the schedule this row answers. Unique: two cron calls at once cannot both
      // start a paid search
      name: 'scheduledFor',
      type: 'date',
      unique: true,
      admin: { hidden: true },
    },
    {
      // Started by the autopilot: the agent goes on by itself until the owner presses a button
      name: 'autopilot',
      type: 'checkbox',
      defaultValue: false,
      admin: { position: 'sidebar', ...readOnly, condition: (data) => Boolean(data?.autopilot) },
    },
    {
      // Autopilot: without an answer by then, the article is written without one
      name: 'answerBy',
      type: 'date',
      admin: { hidden: true },
    },
    {
      // Autopilot: the draft goes live at this moment unless the owner stops it
      name: 'publishAt',
      label: 'Publishes by itself at',
      type: 'date',
      index: true,
      admin: {
        position: 'sidebar',
        ...readOnly,
        date: { pickerAppearance: 'dayAndTime' },
        condition: (data) => Boolean(data?.publishAt),
      },
    },
    {
      // updatedAt of the post right after the agent saved it. A later one = edited by hand
      name: 'postSavedAt',
      type: 'date',
      admin: { hidden: true },
    },
  ],
}
