'use strict';

const { getAuth } = require('@clerk/express');

async function getCurrentUser(req, res) {
  const auth = req.clerkAuth || getAuth(req);

  if (!auth.isAuthenticated || !auth.userId) {
    return res.status(401).json({
      success: false,
      message: 'Authentication required.',
    });
  }

  return res.json({
    success: true,
    data: {
      user_id: auth.userId,
      organization_id: auth.orgId || null,
      organization_slug: auth.orgSlug || null,
      organization_role: auth.orgRole || null,
      permissions: auth.orgPermissions || [],
    },
  });
}

module.exports = { getCurrentUser };
