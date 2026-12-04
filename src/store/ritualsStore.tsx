import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type {
  AdminTab,
  AppNotification,
  AuditEvent,
  AuthSession,
  CampusAd,
  CartItem,
  CustomerTab,
  FollowEdge,
  GroupOrder,
  ManagerTab,
  Order,
  OrderParticipantSnapshot,
  Product,
  Restaurant,
  SupportIssue,
  Tenant,
  User,
  UserRole,
  WorkerTab,
} from '../types/rituals';
import { apiRequest, clearAuthTokens, getAccessToken, saveAuthTokens } from '../utils/api';
import { generateRequestId, splitIntegerPaise } from '../utils/money';

interface ActionResult<T = void> {
  ok: boolean;
  error?: string;
  data?: T;
}

interface CartState {
  restaurantId: string;
  mode: 'group' | 'individual';
  groupId?: string;
  meetingPoint: string;
  items: CartItem[];
  lastValidatedPriceSnapshot: Record<string, number>;
}

interface RitualsContextValue {
  nowMs: number;
  tenants: Tenant[];
  tenantsLoading: boolean;
  tenantLoadError: string;
  retryLoadTenants: () => void;
  selectedTenantId: string;
  setSelectedTenantId: (tenantId: string) => void;
  catalogLoading: boolean;
  catalogError: string;
  adminUsersLoading: boolean;
  adminUsersError: string;
  retryLoadAdminUsers: () => void;
  session: AuthSession;
  currentUser: User;
  activeTenant: Tenant;

  // Navigation state
  customerTab: CustomerTab;
  setCustomerTab: (tab: CustomerTab) => void;
  managerTab: ManagerTab;
  setManagerTab: (tab: ManagerTab) => void;
  workerTab: WorkerTab;
  setWorkerTab: (tab: WorkerTab) => void;
  adminTab: AdminTab;
  setAdminTab: (tab: AdminTab) => void;
  selectedRestaurantId: string;
  setSelectedRestaurantId: (id: string) => void;

  // Tenant-scoped collections
  users: User[];
  tenantUsers: User[];
  restaurants: Restaurant[];
  tenantRestaurants: Restaurant[];
  products: Product[];
  tenantProducts: Product[];
  follows: FollowEdge[];
  tenantFollows: FollowEdge[];
  groups: GroupOrder[];
  eligibleGroups: GroupOrder[];
  orders: Order[];
  customerOrders: Order[];
  notifications: AppNotification[];
  userNotifications: AppNotification[];
  unreadCount: number;
  ads: CampusAd[];
  activeTenantAd: CampusAd | undefined;
  issues: SupportIssue[];
  tenantIssues: SupportIssue[];
  auditEvents: AuditEvent[];
  tenantAuditEvents: AuditEvent[];
  extraChargePaise: number;
  cart: CartState;

  // Auth & Role Switching
  registerWithEmail: (name: string, email: string, publicId: string, tenantId: string, password: string) => Promise<ActionResult<{ demoOtp?: string; pendingUserId: string }>>;
  registerWorkerWithEmail: (name: string, email: string, publicId: string, tenantId: string, password: string) => Promise<ActionResult<{ demoOtp?: string; pendingUserId: string }>>;
  bootstrapAdmin: (name: string, email: string, publicId: string, tenantId: string, password: string, setupToken: string) => Promise<ActionResult<{ demoOtp?: string; pendingUserId: string }>>;
  requestLoginOtp: (email: string, password: string) => Promise<ActionResult<{ demoOtp?: string; userId: string }>>;
  resendEmailOtp: (email: string) => Promise<ActionResult<{ demoOtp?: string; userId: string }>>;
  verifyEmailOtp: (userId: string, otp: string) => Promise<ActionResult<{ pendingApproval?: boolean }>>;
  logout: () => void;

  // Profile & Social Graph
  lookupPublicProfile: (exactPublicId: string) => User | null;
  toggleFollow: (targetUserId: string) => ActionResult;

  // Cart & Checkout
  setCartRestaurant: (restaurantId: string) => void;
  setCartMode: (mode: 'group' | 'individual', groupId?: string) => void;
  setCartMeetingPoint: (point: string) => void;
  updateCartQty: (product: Product, delta: number) => void;
  clearCart: () => void;
  validateCartBeforeCheckout: () => {
    valid: boolean;
    priceChanges: Array<{ productId: string; name: string; oldPricePaise: number; newPricePaise: number }>;
    unavailableItems: string[];
  };
  acceptPriceChanges: () => void;
  checkoutCart: (idempotencyKey: string) => ActionResult<Order>;

  // Groups
  createGroup: (restaurantId: string, meetingPoint: string, deadlineMins: number) => ActionResult<GroupOrder>;
  joinGroupWithCart: (groupId: string) => ActionResult;
  resolveHostAloneGroup: (groupId: string, action: 'convert_solo' | 'cancel') => ActionResult;
  confirmReadyGroup: (groupId: string) => ActionResult<Order>;

  // Orders & Support
  markNotificationsRead: () => void;
  submitSupportIssue: (orderCode: string, description: string) => ActionResult;

  // Manager Actions
  createProduct: (restaurantId: string, name: string, description: string, pricePaise: number) => ActionResult;
  updateProduct: (productId: string, updates: Partial<Pick<Product, 'name' | 'description' | 'pricePaise' | 'active'>>) => ActionResult;
  markOrderPacked: (orderId: string) => ActionResult;

  // Worker Actions
  markOrderComing: (orderId: string) => ActionResult;
  verifyDeliveryOtp: (orderId: string, enteredOtp: string) => ActionResult;
  recordCashCollection: (orderId: string, status: 'recorded' | 'disputed', amountPaise: number) => ActionResult;

  // Admin Actions
  toggleUserStatus: (userId: string) => ActionResult;
  approveWorker: (userId: string) => Promise<ActionResult<User>>;
  toggleRestaurantActive: (restaurantId: string) => ActionResult;
  retryWorkerAssignment: (orderId: string) => ActionResult;
  setExtraChargePaise: (paise: number) => ActionResult;
  updateAd: (adId: string, updates: Partial<Pick<CampusAd, 'kicker' | 'headline' | 'body' | 'ctaLabel' | 'active'>>) => ActionResult;
  resolveSupportIssue: (issueId: string) => ActionResult;
}

const RitualsContext = createContext<RitualsContextValue | null>(null);

const EMPTY_USER: User = {
  id: '',
  publicId: '',
  name: '',
  initials: '',
  email: '',
  role: 'customer',
  tenantId: '',
  status: 'pending',
  emailVerified: false,
};

const EMPTY_TENANT: Tenant = { id: '', name: '', shortName: '' };

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'The request failed unexpectedly.';
}

function computeGroupOrder(
  group: GroupOrder,
  restaurant: Restaurant,
  extraChargePaise: number,
  users: User[],
  orderNumber: number,
  nowMs: number
): Order {
  const count = group.participants.length;
  const feeShares = splitIntegerPaise(restaurant.deliveryFeePaise, count);
  const extraShares = splitIntegerPaise(extraChargePaise, count);

  const participantSnapshots: OrderParticipantSnapshot[] = group.participants.map((p, idx) => {
    const user = users.find((u) => u.id === p.userId);
    const itemsSubtotalPaise = p.items.reduce((sum, item) => sum + item.unitPricePaise * item.qty, 0);
    const deliverySharePaise = feeShares[idx] ?? 0;
    const extraChargeSharePaise = extraShares[idx] ?? 0;
    return {
      userId: p.userId,
      publicId: user?.publicId ?? '@student',
      name: user?.name ?? 'Student',
      items: p.items,
      itemsSubtotalPaise,
      deliverySharePaise,
      extraChargeSharePaise,
      totalDuePaise: itemsSubtotalPaise + deliverySharePaise + extraChargeSharePaise,
    };
  });

  const totalOrderPaise = participantSnapshots.reduce((s, p) => s + p.totalDuePaise, 0);
  const otp = String(1000 + Math.floor(Math.random() * 9000));

  return {
    id: `ord-${orderNumber}`,
    orderCode: `#RIT-${orderNumber}`,
    tenantId: group.tenantId,
    type: count > 1 ? 'group' : 'individual',
    groupId: group.id,
    hostUserId: group.hostUserId,
    restaurantId: group.restaurantId,
    meetingPoint: group.meetingPoint,
    deliveryFeePaise: restaurant.deliveryFeePaise,
    extraChargePaise,
    totalOrderPaise,
    fulfillmentStatus: 'confirmed',
    deliveryOtp: otp,
    otpAttempts: 0,
    otpLocked: false,
    cashStatus: 'due',
    cashCollectedPaise: 0,
    createdAtMs: nowMs,
    participants: participantSnapshots,
  };
}

export const RitualsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [selectedTenantId, setSelectedTenantIdState] = useState('');
  const [tenantsLoading, setTenantsLoading] = useState(true);
  const [tenantLoadError, setTenantLoadError] = useState('');
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState('');
  const [adminUsersLoading, setAdminUsersLoading] = useState(false);
  const [adminUsersError, setAdminUsersError] = useState('');
  const [users, setUsers] = useState<User[]>([]);
  const [follows, setFollows] = useState<FollowEdge[]>([]);
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [groups, setGroups] = useState<GroupOrder[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [ads, setAds] = useState<CampusAd[]>([]);
  const [issues, setIssues] = useState<SupportIssue[]>([]);
  const [auditEvents, setAuditEvents] = useState<AuditEvent[]>([]);
  const [extraChargeByTenant, setExtraChargeByTenant] = useState<Record<string, number>>({});
  const [orderSeq, setOrderSeq] = useState<number>(1);
  const [processedIdempotencyKeys, setProcessedIdempotencyKeys] = useState<Record<string, Order>>({});

  const [session, setSession] = useState<AuthSession>({
    authenticated: false,
    userId: '',
    tenantId: '',
    jwtExpiresAtMs: 0,
  });

  const [customerTab, setCustomerTab] = useState<CustomerTab>('home');
  const [managerTab, setManagerTab] = useState<ManagerTab>('orders');
  const [workerTab, setWorkerTab] = useState<WorkerTab>('assigned');
  const [adminTab, setAdminTab] = useState<AdminTab>('users');
  const [selectedRestaurantId, setSelectedRestaurantId] = useState<string>('');

  const [cart, setCart] = useState<CartState>({
    restaurantId: '',
    mode: 'individual',
    meetingPoint: '',
    items: [],
    lastValidatedPriceSnapshot: {},
  });

  const currentUser = useMemo(
    () => users.find((u) => u.id === session.userId) ?? EMPTY_USER,
    [users, session.userId]
  );

  const activeTenant = useMemo(() => {
    const tenantId = session.authenticated ? session.tenantId : selectedTenantId;
    return (
      tenants.find((tenant) => tenant.id === tenantId) ??
      (!session.authenticated ? tenants[0] : undefined) ??
      EMPTY_TENANT
    );
  }, [tenants, session.authenticated, session.tenantId, selectedTenantId]);

  const selectTenant = (tenantId: string) => {
    if (tenantId === selectedTenantId) return;
    setCatalogLoading(true);
    setCatalogError('');
    setSelectedTenantIdState(tenantId);
  };

  const loadAdminUsers = useCallback(async () => {
    setAdminUsersLoading(true);
    setAdminUsersError('');
    try {
      const users = await apiRequest<User[]>('/admin/users', {
        authenticated: true,
      });
      setUsers(users);
    } catch (error) {
      setAdminUsersError(getErrorMessage(error));
    } finally {
      setAdminUsersLoading(false);
    }
  }, []);

  const loadTenants = useCallback(async () => {
    setTenantsLoading(true);
    setTenantLoadError('');
    try {
      const data = await apiRequest<Array<Pick<Tenant, 'id' | 'name' | 'shortName'>>>('/tenants');
      setTenants(data.map(({ id, name, shortName }) => ({ id, name, shortName })));
    } catch (error) {
      setTenantLoadError(getErrorMessage(error));
    } finally {
      setTenantsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTenants();
    const token = getAccessToken();
    if (!token) return;

    let active = true;
    void apiRequest<{ user: User; tenant: Tenant }>('/auth/me', { authenticated: true })
      .then(({ user, tenant }) => {
        if (!active) return;
        setUsers([user]);
        setTenants((previous) =>
          previous.some((item) => item.id === tenant.id) ? previous : [...previous, tenant]
        );
        setSession({
          authenticated: true,
          userId: user.id,
          tenantId: tenant.id,
          jwtExpiresAtMs: Date.now() + 15 * 60 * 1000,
        });
      })
      .catch((error: unknown) => {
        if (!active) return;
        clearAuthTokens();
        setTenantLoadError(getErrorMessage(error));
      });

    return () => {
      active = false;
    };
  }, [loadTenants]);

  useEffect(() => {
    if (!activeTenant.id) {
      if (!tenantsLoading) setCatalogLoading(false);
      return;
    }
    let active = true;

    const loadCatalog = async () => {
      setCatalogLoading(true);
      setCatalogError('');
      setRestaurants([]);
      setProducts([]);
      setAds([]);
      try {
        const path = session.authenticated
          ? '/restaurants'
          : `/restaurants/public?tenantId=${encodeURIComponent(activeTenant.id)}`;
        const data = await apiRequest<{
          restaurants: Restaurant[];
          products: Product[];
          extraChargePaise?: number;
          activeAd?: CampusAd | null;
        }>(path, { authenticated: session.authenticated });
        if (!active) return;
        setRestaurants(data.restaurants);
        setProducts(data.products);
        if (session.authenticated) {
          setAds(data.activeAd ? [data.activeAd] : []);
          const extraChargePaise = data.extraChargePaise;
          if (typeof extraChargePaise === 'number') {
            setExtraChargeByTenant((previous) => ({
              ...previous,
              [session.tenantId]: extraChargePaise,
            }));
          }
        }
        const firstRestaurant = data.restaurants[0];
        if (firstRestaurant) {
          setSelectedRestaurantId(firstRestaurant.id);
          if (session.authenticated) {
            setCart((previous) => ({
              ...previous,
              restaurantId: firstRestaurant.id,
              items: [],
              groupId: undefined,
              lastValidatedPriceSnapshot: {},
            }));
          }
        } else {
          setSelectedRestaurantId('');
        }
      } catch (error) {
        if (active) setCatalogError(getErrorMessage(error));
      } finally {
        if (active) setCatalogLoading(false);
      }
    };

    void loadCatalog();
    return () => {
      active = false;
    };
  }, [activeTenant.id, session.authenticated, session.userId, session.tenantId, tenantsLoading]);

  useEffect(() => {
    if (session.authenticated && currentUser.role === 'admin') {
      void loadAdminUsers();
    }
  }, [session.authenticated, session.userId, currentUser.role, loadAdminUsers]);

  const extraChargePaise = extraChargeByTenant[activeTenant.id] ?? 0;

  const appendAudit = (
    actor: User,
    action: string,
    entityId: string,
    outcome: 'success' | 'denied' | 'failed',
    reason?: string
  ) => {
    const evt: AuditEvent = {
      id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      tenantId: actor.tenantId,
      actorId: actor.id,
      actorPublicId: actor.publicId,
      role: actor.role,
      action,
      entityId,
      timestampMs: Date.now(),
      requestId: generateRequestId(),
      outcome,
      reason,
    };
    setAuditEvents((prev) => [evt, ...prev]);
  };

  // Live 1s clock + automatic deadline closure worker (FR-GRP-04)
  useEffect(() => {
    const timer = window.setInterval(() => {
      const tick = Date.now();
      setNowMs(tick);
      setGroups((prevGroups) => {
        let changed = false;
        const next = prevGroups.map((g) => {
          if (g.status === 'open' && tick >= g.deadlineUtcMs) {
            changed = true;
            // Edge Case (PRD Section 10): Host alone at closure -> Do not silently convert; request confirmation
            if (g.participants.length <= 1) {
              return { ...g, status: 'closed_awaiting_host' as const };
            }
            return { ...g, status: 'closed_awaiting_host' as const };
          }
          return g;
        });
        return changed ? next : prevGroups;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  // Tenant-scoped selectors (Architecture Section 04: explicit repository predicates)
  const tenantUsers = useMemo(
    () => users.filter((u) => u.tenantId === activeTenant.id),
    [users, activeTenant.id]
  );
  const tenantRestaurants = useMemo(
    () => restaurants.filter((r) => r.tenantId === activeTenant.id),
    [restaurants, activeTenant.id]
  );
  const tenantProducts = useMemo(
    () => products.filter((p) => p.tenantId === activeTenant.id),
    [products, activeTenant.id]
  );
  const tenantFollows = useMemo(
    () => follows.filter((f) => f.tenantId === activeTenant.id),
    [follows, activeTenant.id]
  );

  const eligibleGroups = useMemo(() => {
    const followingIds = new Set(
      tenantFollows.filter((f) => f.followerId === currentUser.id).map((f) => f.followingId)
    );
    return groups.filter(
      (g) =>
        g.tenantId === activeTenant.id &&
        g.status !== 'cancelled' &&
        (g.hostUserId === currentUser.id ||
          followingIds.has(g.hostUserId) ||
          g.participants.some((p) => p.userId === currentUser.id))
    );
  }, [groups, tenantFollows, currentUser.id, activeTenant.id]);

  const customerOrders = useMemo(
    () =>
      orders.filter(
        (o) =>
          o.tenantId === activeTenant.id &&
          (o.hostUserId === currentUser.id ||
            o.participants.some((p) => p.userId === currentUser.id))
      ),
    [orders, activeTenant.id, currentUser.id]
  );

  const userNotifications = useMemo(
    () =>
      notifications.filter(
        (n) => n.tenantId === activeTenant.id && n.recipientUserId === currentUser.id
      ),
    [notifications, activeTenant.id, currentUser.id]
  );

  const unreadCount = useMemo(
    () => userNotifications.filter((n) => !n.read).length,
    [userNotifications]
  );

  const activeTenantAd = useMemo(
    () => ads.find((a) => a.tenantId === activeTenant.id && a.active),
    [ads, activeTenant.id]
  );

  const tenantIssues = useMemo(
    () => issues.filter((i) => i.tenantId === activeTenant.id),
    [issues, activeTenant.id]
  );

  const tenantAuditEvents = useMemo(
    () => auditEvents.filter((a) => a.tenantId === activeTenant.id),
    [auditEvents, activeTenant.id]
  );

  // Actions
  const registerWithEmail = async (
    name: string,
    email: string,
    publicIdRaw: string,
    tenantId: string,
    password: string
  ): Promise<ActionResult<{ demoOtp?: string; pendingUserId: string }>> => {
    const publicId = publicIdRaw.trim().startsWith('@')
      ? publicIdRaw.trim().toLowerCase()
      : `@${publicIdRaw.trim().toLowerCase()}`;
    try {
      const data = await apiRequest<{ pendingUserId: string; demoOtp?: string }>('/auth/register', {
        method: 'POST',
        body: { name, email, publicId, tenantId, password },
      });
      return { ok: true, data };
    } catch (error) {
      return { ok: false, error: getErrorMessage(error) };
    }
  };

  const registerWorkerWithEmail = async (
    name: string,
    email: string,
    publicIdRaw: string,
    tenantId: string,
    password: string
  ): Promise<ActionResult<{ demoOtp?: string; pendingUserId: string }>> => {
    const publicId = publicIdRaw.trim().startsWith('@')
      ? publicIdRaw.trim().toLowerCase()
      : `@${publicIdRaw.trim().toLowerCase()}`;
    try {
      const data = await apiRequest<{ pendingUserId: string; demoOtp?: string }>('/auth/register-worker', {
        method: 'POST',
        body: { name, email, publicId, tenantId, password },
      });
      return { ok: true, data };
    } catch (error) {
      return { ok: false, error: getErrorMessage(error) };
    }
  };

  const bootstrapAdmin = async (
    name: string,
    email: string,
    publicIdRaw: string,
    tenantId: string,
    password: string,
    setupToken: string
  ): Promise<ActionResult<{ demoOtp?: string; pendingUserId: string }>> => {
    const publicId = publicIdRaw.trim().startsWith('@')
      ? publicIdRaw.trim().toLowerCase()
      : `@${publicIdRaw.trim().toLowerCase()}`;
    try {
      const data = await apiRequest<{ pendingUserId: string; demoOtp?: string }>('/auth/bootstrap-admin', {
        method: 'POST',
        body: { name, email, publicId, tenantId, password, setupToken },
      });
      return { ok: true, data };
    } catch (error) {
      return { ok: false, error: getErrorMessage(error) };
    }
  };

  const requestLoginOtp = async (
    email: string,
    password: string
  ): Promise<ActionResult<{ demoOtp?: string; userId: string }>> => {
    try {
      const data = await apiRequest<{ userId: string; demoOtp?: string }>('/auth/login-otp', {
        method: 'POST',
        body: { email, password },
      });
      return { ok: true, data };
    } catch (error) {
      return { ok: false, error: getErrorMessage(error) };
    }
  };

  const resendEmailOtp = async (
    email: string
  ): Promise<ActionResult<{ demoOtp?: string; userId: string }>> => {
    try {
      const data = await apiRequest<{ userId: string; demoOtp?: string }>('/auth/resend-otp', {
        method: 'POST',
        body: { email },
      });
      return { ok: true, data };
    } catch (error) {
      return { ok: false, error: getErrorMessage(error) };
    }
  };

  const verifyEmailOtp = async (
    userId: string,
    otp: string
  ): Promise<ActionResult<{ pendingApproval?: boolean }>> => {
    try {
      const data = await apiRequest<{
        pendingApproval?: boolean;
        accessToken?: string;
        refreshToken?: string;
        jwtExpiresAtMs?: number;
        user?: User;
        tenant?: Tenant;
      }>('/auth/verify-otp', {
        method: 'POST',
        body: { userId, otp },
      });
      if (data.pendingApproval) {
        return { ok: true, data: { pendingApproval: true } };
      }
      const user = data.user;
      const tenant = data.tenant;
      if (
        !data.accessToken ||
        !data.refreshToken ||
        typeof data.jwtExpiresAtMs !== 'number' ||
        !user ||
        !tenant
      ) {
        throw new Error('Backend verification response is missing session data.');
      }
      saveAuthTokens({
        accessToken: data.accessToken,
        refreshToken: data.refreshToken,
        jwtExpiresAtMs: data.jwtExpiresAtMs,
      });
      setUsers([user]);
      setTenants((previous) =>
        previous.some((item) => item.id === tenant.id)
          ? previous
          : [...previous, tenant]
      );
      setSession({
        authenticated: true,
        userId: user.id,
        tenantId: user.tenantId,
        jwtExpiresAtMs: data.jwtExpiresAtMs,
      });
      return { ok: true, data: {} };
    } catch (error) {
      return { ok: false, error: getErrorMessage(error) };
    }
  };

  const logout = () => {
    clearAuthTokens();
    setUsers([]);
    setRestaurants([]);
    setProducts([]);
    setCart({
      restaurantId: '',
      mode: 'individual',
      meetingPoint: '',
      items: [],
      lastValidatedPriceSnapshot: {},
    });
    setSession({ authenticated: false, userId: '', tenantId: '', jwtExpiresAtMs: 0 });
  };

  const lookupPublicProfile = (exactPublicId: string): User | null => {
    const q = exactPublicId.trim().toLowerCase();
    if (!q) return null;
    const normalized = q.startsWith('@') ? q : `@${q}`;
    // FR-USER-01 + Architecture 04: Exact ID within tenant, never returns private email
    return (
      tenantUsers.find(
        (u) => u.publicId.toLowerCase() === normalized && u.role === 'customer' && u.status === 'active'
      ) ?? null
    );
  };

  const toggleFollow = (targetUserId: string): ActionResult => {
    if (targetUserId === currentUser.id) {
      return { ok: false, error: 'Self-follow is not allowed.' };
    }
    const target = tenantUsers.find((u) => u.id === targetUserId);
    if (!target) {
      return { ok: false, error: 'Cross-tenant or unknown user cannot be followed.' };
    }
    const existing = tenantFollows.find(
      (f) => f.followerId === currentUser.id && f.followingId === targetUserId
    );
    if (existing) {
      setFollows((prev) => prev.filter((f) => f.id !== existing.id));
    } else {
      setFollows((prev) => [
        ...prev,
        {
          id: `f-${Date.now()}`,
          tenantId: activeTenant.id,
          followerId: currentUser.id,
          followingId: targetUserId,
        },
      ]);
    }
    return { ok: true };
  };

  const setCartRestaurant = (restaurantId: string) => {
    setSelectedRestaurantId(restaurantId);
    setCart((prev) => {
      if (prev.restaurantId === restaurantId) return prev;
      return {
        restaurantId,
        mode: 'individual',
        groupId: undefined,
        meetingPoint: prev.meetingPoint || 'North Gate Hostel',
        items: [],
        lastValidatedPriceSnapshot: {},
      };
    });
  };

  const setCartMode = (mode: 'group' | 'individual', groupId?: string) => {
    setCart((prev) => ({
      ...prev,
      mode,
      groupId: mode === 'group' ? groupId ?? prev.groupId : undefined,
    }));
  };

  const setCartMeetingPoint = (meetingPoint: string) => {
    setCart((prev) => ({ ...prev, meetingPoint }));
  };

  const updateCartQty = (product: Product, delta: number) => {
    if (!product.active && delta > 0) return;
    setCart((prev) => {
      const baseItems = prev.restaurantId === product.restaurantId ? prev.items : [];
      const existing = baseItems.find((i) => i.productId === product.id);
      let nextItems: CartItem[];
      if (!existing) {
        if (delta <= 0) return prev;
        nextItems = [
          ...baseItems,
          { productId: product.id, name: product.name, unitPricePaise: product.pricePaise, qty: delta },
        ];
      } else {
        const nextQty = existing.qty + delta;
        if (nextQty <= 0) {
          nextItems = baseItems.filter((i) => i.productId !== product.id);
        } else {
          nextItems = baseItems.map((i) => (i.productId === product.id ? { ...i, qty: nextQty } : i));
        }
      }
      return {
        ...prev,
        restaurantId: product.restaurantId,
        items: nextItems,
        lastValidatedPriceSnapshot: {
          ...prev.lastValidatedPriceSnapshot,
          [product.id]: existing?.unitPricePaise ?? product.pricePaise,
        },
      };
    });
    setSelectedRestaurantId(product.restaurantId);
  };

  const clearCart = () => {
    setCart((prev) => ({ ...prev, items: [] }));
  };

  const validateCartBeforeCheckout = () => {
    const priceChanges: Array<{
      productId: string;
      name: string;
      oldPricePaise: number;
      newPricePaise: number;
    }> = [];
    const unavailableItems: string[] = [];

    cart.items.forEach((item) => {
      const live = products.find((p) => p.id === item.productId);
      if (!live || !live.active) {
        unavailableItems.push(item.name);
      } else if (live.pricePaise !== item.unitPricePaise) {
        priceChanges.push({
          productId: item.productId,
          name: live.name,
          oldPricePaise: item.unitPricePaise,
          newPricePaise: live.pricePaise,
        });
      }
    });

    return {
      valid: priceChanges.length === 0 && unavailableItems.length === 0,
      priceChanges,
      unavailableItems,
    };
  };

  const acceptPriceChanges = () => {
    setCart((prev) => ({
      ...prev,
      items: prev.items
        .map((item) => {
          const live = products.find((p) => p.id === item.productId);
          if (!live || !live.active) return null;
          return { ...item, name: live.name, unitPricePaise: live.pricePaise };
        })
        .filter((x): x is CartItem => x !== null),
    }));
  };

  const checkoutCart = (idempotencyKey: string): ActionResult<Order> => {
    if (processedIdempotencyKeys[idempotencyKey]) {
      return { ok: true, data: processedIdempotencyKeys[idempotencyKey] };
    }
    if (cart.items.length === 0) {
      return { ok: false, error: 'Cannot checkout with an empty cart.' };
    }
    const validation = validateCartBeforeCheckout();
    if (!validation.valid) {
      return {
        ok: false,
        error:
          validation.unavailableItems.length > 0
            ? `Unavailable item(s): ${validation.unavailableItems.join(', ')}. Remove them to continue.`
            : 'Menu prices updated by restaurant. Confirm updated prices before placing order.',
      };
    }

    const restaurant = restaurants.find((r) => r.id === cart.restaurantId && r.active);
    if (!restaurant) {
      return { ok: false, error: 'Selected restaurant is currently inactive.' };
    }

    if (cart.mode === 'group' && cart.groupId) {
      const res = joinGroupWithCart(cart.groupId);
      if (!res.ok) return { ok: false, error: res.error };
      return { ok: true };
    }

    const nextNum = orderSeq;
    setOrderSeq((n) => n + 1);
    const itemsSubtotal = cart.items.reduce((s, i) => s + i.unitPricePaise * i.qty, 0);
    const totalDuePaise = itemsSubtotal + restaurant.deliveryFeePaise + extraChargePaise;
    const newOrder: Order = {
      id: `ord-${nextNum}`,
      orderCode: `#RIT-${nextNum}`,
      tenantId: activeTenant.id,
      type: 'individual',
      hostUserId: currentUser.id,
      restaurantId: restaurant.id,
      meetingPoint: cart.meetingPoint.trim() || 'North Gate Hostel',
      deliveryFeePaise: restaurant.deliveryFeePaise,
      extraChargePaise,
      totalOrderPaise: totalDuePaise,
      fulfillmentStatus: 'confirmed',
      deliveryOtp: String(1000 + Math.floor(Math.random() * 9000)),
      otpAttempts: 0,
      otpLocked: false,
      cashStatus: 'due',
      cashCollectedPaise: 0,
      createdAtMs: Date.now(),
      participants: [
        {
          userId: currentUser.id,
          publicId: currentUser.publicId,
          name: currentUser.name,
          items: cart.items,
          itemsSubtotalPaise: itemsSubtotal,
          deliverySharePaise: restaurant.deliveryFeePaise,
          extraChargeSharePaise: extraChargePaise,
          totalDuePaise,
        },
      ],
    };

    setOrders((prev) => [newOrder, ...prev]);
    setProcessedIdempotencyKeys((prev) => ({ ...prev, [idempotencyKey]: newOrder }));
    setCart((prev) => ({ ...prev, items: [] }));
    appendAudit(currentUser, 'INDIVIDUAL_ORDER_CONFIRMED', newOrder.orderCode, 'success');
    return { ok: true, data: newOrder };
  };

  const createGroup = (
    restaurantId: string,
    meetingPoint: string,
    deadlineMins: number
  ): ActionResult<GroupOrder> => {
    const cleanPoint = meetingPoint.trim();
    if (!cleanPoint) {
      return { ok: false, error: 'Campus meeting point is required.' };
    }
    if (deadlineMins <= 0) {
      return { ok: false, error: 'Deadline must be in the future.' };
    }
    const restaurant = tenantRestaurants.find((r) => r.id === restaurantId && r.active);
    if (!restaurant) {
      return { ok: false, error: 'Restaurant not available in your campus tenant.' };
    }

    const now = Date.now();
    const newGroup: GroupOrder = {
      id: `grp-${now}`,
      tenantId: activeTenant.id,
      hostUserId: currentUser.id,
      restaurantId: restaurant.id,
      title: `${restaurant.name.split(' ')[0]} Run — ${cleanPoint}`,
      meetingPoint: cleanPoint,
      deadlineUtcMs: now + deadlineMins * 60 * 1000,
      status: 'open',
      participants: [
        {
          userId: currentUser.id,
          joinedAtMs: now,
          items:
            cart.restaurantId === restaurant.id && cart.items.length > 0
              ? cart.items
              : [],
        },
      ],
    };

    setGroups((prev) => [newGroup, ...prev]);

    // FR-GRP-02 & FR-NOT-01: Notify ONLY current followers in same tenant
    const followerIds = tenantFollows
      .filter((f) => f.followingId === currentUser.id)
      .map((f) => f.followerId);

    const inviteNotifs: AppNotification[] = followerIds.map((fid) => ({
      id: `notif-${now}-${fid}`,
      tenantId: activeTenant.id,
      recipientUserId: fid,
      title: `${currentUser.publicId} invited you`,
      body: `${restaurant.name} • ${cleanPoint} • ${deadlineMins}m window`,
      type: 'group_invite',
      groupId: newGroup.id,
      read: false,
      createdAtMs: now,
    }));

    if (inviteNotifs.length > 0) {
      setNotifications((prev) => [...inviteNotifs, ...prev]);
    }
    appendAudit(currentUser, 'GROUP_CREATED', newGroup.id, 'success');
    return { ok: true, data: newGroup };
  };

  const joinGroupWithCart = (groupId: string): ActionResult => {
    const target = groups.find((g) => g.id === groupId && g.tenantId === activeTenant.id);
    if (!target) {
      return { ok: false, error: 'Group not found in your campus tenant.' };
    }
    const now = Date.now();
    if (target.status !== 'open' || now >= target.deadlineUtcMs) {
      appendAudit(currentUser, 'GROUP_JOIN_REJECTED', target.id, 'denied', 'Group deadline elapsed');
      return { ok: false, error: 'Group has already closed at its deadline.' };
    }
    const isHost = target.hostUserId === currentUser.id;
    const isFollower = tenantFollows.some(
      (f) => f.followerId === currentUser.id && f.followingId === target.hostUserId
    );
    if (!isHost && !isFollower) {
      appendAudit(currentUser, 'GROUP_JOIN_REJECTED', target.id, 'denied', 'Not a follower of host');
      return { ok: false, error: 'Only followers of the group host can join.' };
    }

    const itemsToAttach =
      cart.restaurantId === target.restaurantId && cart.items.length > 0
        ? cart.items
        : [
            {
              productId:
                tenantProducts.find((p) => p.restaurantId === target.restaurantId && p.active)?.id ??
                'item-1',
              name:
                tenantProducts.find((p) => p.restaurantId === target.restaurantId && p.active)
                  ?.name ?? 'Campus Combo',
              unitPricePaise:
                tenantProducts.find((p) => p.restaurantId === target.restaurantId && p.active)
                  ?.pricePaise ?? 6500,
              qty: 1,
            },
          ];

    // FR-GRP-03: Idempotent participant entry (never duplicates participant)
    setGroups((prev) =>
      prev.map((g) => {
        if (g.id !== groupId) return g;
        const exists = g.participants.some((p) => p.userId === currentUser.id);
        const updatedParticipants = exists
          ? g.participants.map((p) =>
              p.userId === currentUser.id ? { ...p, items: itemsToAttach } : p
            )
          : [...g.participants, { userId: currentUser.id, joinedAtMs: now, items: itemsToAttach }];
        return { ...g, participants: updatedParticipants };
      })
    );
    setCart((prev) => ({
      ...prev,
      restaurantId: target.restaurantId,
      mode: 'group',
      groupId: target.id,
      items: [],
    }));
    appendAudit(currentUser, 'GROUP_JOINED', target.id, 'success');
    return { ok: true };
  };

  const resolveHostAloneGroup = (
    groupId: string,
    action: 'convert_solo' | 'cancel'
  ): ActionResult => {
    const group = groups.find((g) => g.id === groupId);
    if (!group || group.hostUserId !== currentUser.id) {
      return { ok: false, error: 'Only the group host can resolve closure.' };
    }
    if (action === 'cancel') {
      setGroups((prev) =>
        prev.map((g) => (g.id === groupId ? { ...g, status: 'cancelled' } : g))
      );
      appendAudit(currentUser, 'GROUP_CANCELLED_AT_CLOSURE', groupId, 'success');
      return { ok: true };
    }
    const res = confirmReadyGroup(groupId);
    return { ok: res.ok, error: res.error };
  };

  const confirmReadyGroup = (groupId: string): ActionResult<Order> => {
    const group = groups.find((g) => g.id === groupId);
    if (!group) return { ok: false, error: 'Group not found.' };
    if (group.hostUserId !== currentUser.id) {
      return { ok: false, error: 'Only the host can finalize and confirm this group order.' };
    }
    if (group.status === 'confirmed') {
      return { ok: false, error: 'Group is already confirmed.' };
    }
    const restaurant = restaurants.find((r) => r.id === group.restaurantId && r.active);
    if (!restaurant) return { ok: false, error: 'Restaurant inactive.' };

    // Ensure every participant has at least 1 item or valid items
    const nonEmptyGroup: GroupOrder = {
      ...group,
      participants: group.participants.map((p) =>
        p.items.length > 0
          ? p
          : {
              ...p,
              items: [
                {
                  productId:
                    tenantProducts.find((pr) => pr.restaurantId === restaurant.id && pr.active)?.id ??
                    'default',
                  name:
                    tenantProducts.find((pr) => pr.restaurantId === restaurant.id && pr.active)
                      ?.name ?? 'Campus Special',
                  unitPricePaise:
                    tenantProducts.find((pr) => pr.restaurantId === restaurant.id && pr.active)
                      ?.pricePaise ?? 6500,
                  qty: 1,
                },
              ],
            }
      ),
    };

    const nextNum = orderSeq;
    setOrderSeq((n) => n + 1);
    const frozenOrder = computeGroupOrder(
      nonEmptyGroup,
      restaurant,
      extraChargePaise,
      users,
      nextNum,
      Date.now()
    );

    setGroups((prev) =>
      prev.map((g) => (g.id === groupId ? { ...nonEmptyGroup, status: 'confirmed' } : g))
    );
    setOrders((prev) => [frozenOrder, ...prev]);
    appendAudit(currentUser, 'GROUP_ORDER_CONFIRMED', frozenOrder.orderCode, 'success');
    return { ok: true, data: frozenOrder };
  };

  const markNotificationsRead = () => {
    setNotifications((prev) =>
      prev.map((n) => (n.recipientUserId === currentUser.id ? { ...n, read: true } : n))
    );
  };

  const submitSupportIssue = (orderCode: string, description: string): ActionResult => {
    if (!description.trim()) {
      return { ok: false, error: 'Describe the issue before submitting.' };
    }
    const newIssue: SupportIssue = {
      id: `iss-${Date.now()}`,
      tenantId: activeTenant.id,
      orderCode,
      reporterUserId: currentUser.id,
      description: description.trim(),
      status: 'open',
      createdAtMs: Date.now(),
    };
    setIssues((prev) => [newIssue, ...prev]);
    appendAudit(currentUser, 'ISSUE_REPORTED', orderCode, 'success');
    return { ok: true };
  };

  // Manager Actions
  const createProduct = (
    restaurantId: string,
    name: string,
    description: string,
    pricePaise: number
  ): ActionResult => {
    if (currentUser.role !== 'manager' || currentUser.restaurantId !== restaurantId) {
      appendAudit(currentUser, 'PRODUCT_CREATE_DENIED', restaurantId, 'denied');
      return { ok: false, error: 'Unauthorized: manager can only edit own restaurant.' };
    }
    if (!name.trim() || pricePaise <= 0) {
      return { ok: false, error: 'Provide item name and positive price.' };
    }
    const item: Product = {
      id: `prod-${Date.now()}`,
      restaurantId,
      tenantId: currentUser.tenantId,
      name: name.trim(),
      description: description.trim() || 'Freshly prepared campus kitchen item.',
      pricePaise: Math.round(pricePaise),
      active: true,
    };
    setProducts((prev) => [item, ...prev]);
    appendAudit(currentUser, 'PRODUCT_CREATED', item.id, 'success');
    return { ok: true };
  };

  const updateProduct = (
    productId: string,
    updates: Partial<Pick<Product, 'name' | 'description' | 'pricePaise' | 'active'>>
  ): ActionResult => {
    const existing = products.find((p) => p.id === productId);
    if (!existing) return { ok: false, error: 'Product not found.' };
    if (currentUser.role !== 'manager' || currentUser.restaurantId !== existing.restaurantId) {
      appendAudit(currentUser, 'PRODUCT_UPDATE_DENIED', productId, 'denied');
      return { ok: false, error: 'Unauthorized: cannot edit another restaurant catalog.' };
    }
    setProducts((prev) => prev.map((p) => (p.id === productId ? { ...p, ...updates } : p)));
    appendAudit(currentUser, 'PRODUCT_UPDATED', productId, 'success');
    return { ok: true };
  };

  const markOrderPacked = (orderId: string): ActionResult => {
    const order = orders.find((o) => o.id === orderId);
    if (!order) return { ok: false, error: 'Order not found.' };
    if (currentUser.role !== 'manager' || currentUser.restaurantId !== order.restaurantId) {
      appendAudit(currentUser, 'ORDER_PACK_DENIED', order.orderCode, 'denied');
      return { ok: false, error: 'Only owning restaurant manager can pack this order.' };
    }
    if (order.fulfillmentStatus !== 'confirmed') {
      return { ok: false, error: 'Only confirmed orders can transition to packed.' };
    }

    // FR-FUL-03: Assign available active worker in tenant
    const availableWorker = users.find(
      (u) => u.tenantId === order.tenantId && u.role === 'worker' && u.status === 'active'
    );

    setOrders((prev) =>
      prev.map((o) => {
        if (o.id !== orderId) return o;
        if (availableWorker) {
          return {
            ...o,
            fulfillmentStatus: 'assigned',
            assignedWorkerId: availableWorker.id,
            pendingAssignmentReason: undefined,
          };
        }
        return {
          ...o,
          fulfillmentStatus: 'packed',
          assignedWorkerId: undefined,
          pendingAssignmentReason: 'No active delivery worker available',
        };
      })
    );

    appendAudit(
      currentUser,
      availableWorker ? 'ORDER_PACKED_AND_ASSIGNED' : 'ORDER_PACKED_PENDING_WORKER',
      order.orderCode,
      'success'
    );
    return { ok: true };
  };

  // Worker Actions
  const markOrderComing = (orderId: string): ActionResult => {
    const order = orders.find((o) => o.id === orderId);
    if (!order) return { ok: false, error: 'Order not found.' };
    if (currentUser.role !== 'worker' || order.assignedWorkerId !== currentUser.id) {
      appendAudit(currentUser, 'WORKER_COMING_DENIED', order.orderCode, 'denied');
      return { ok: false, error: 'Only the assigned delivery worker can start delivery.' };
    }
    if (order.fulfillmentStatus !== 'assigned') {
      return { ok: false, error: 'Order must be in assigned state before coming.' };
    }
    setOrders((prev) =>
      prev.map((o) => (o.id === orderId ? { ...o, fulfillmentStatus: 'coming' } : o))
    );
    appendAudit(currentUser, 'WORKER_COMING', order.orderCode, 'success');
    return { ok: true };
  };

  const verifyDeliveryOtp = (orderId: string, enteredOtp: string): ActionResult => {
    const order = orders.find((o) => o.id === orderId);
    if (!order) return { ok: false, error: 'Order not found.' };
    if (currentUser.role !== 'worker' || order.assignedWorkerId !== currentUser.id) {
      appendAudit(currentUser, 'OTP_VERIFY_DENIED', order.orderCode, 'denied');
      return { ok: false, error: 'Only assigned worker can verify handover OTP.' };
    }
    if (order.fulfillmentStatus === 'delivered') {
      return { ok: false, error: 'Order already delivered and OTP consumed.' };
    }
    if (order.otpLocked || order.otpAttempts >= 3) {
      return { ok: false, error: 'OTP verification locked after 3 invalid attempts. Escalate to admin.' };
    }
    if (enteredOtp.trim() !== order.deliveryOtp) {
      const nextAttempts = order.otpAttempts + 1;
      const locked = nextAttempts >= 3;
      setOrders((prev) =>
        prev.map((o) =>
          o.id === orderId ? { ...o, otpAttempts: nextAttempts, otpLocked: locked } : o
        )
      );
      // FR-AUD-01: Never log OTP values!
      appendAudit(
        currentUser,
        'DELIVERY_OTP_REJECTED',
        order.orderCode,
        'failed',
        `Attempt ${nextAttempts}/3`
      );
      return {
        ok: false,
        error: locked
          ? '3 invalid OTP attempts. Handover locked; contact admin.'
          : `Incorrect OTP. ${3 - nextAttempts} attempt(s) remaining.`,
      };
    }

    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? {
              ...o,
              fulfillmentStatus: 'delivered',
              deliveredAtMs: Date.now(),
              otpAttempts: o.otpAttempts + 1,
            }
          : o
      )
    );
    appendAudit(currentUser, 'DELIVERY_OTP_VERIFIED', order.orderCode, 'success');
    return { ok: true };
  };

  const recordCashCollection = (
    orderId: string,
    status: 'recorded' | 'disputed',
    amountPaise: number
  ): ActionResult => {
    const order = orders.find((o) => o.id === orderId);
    if (!order) return { ok: false, error: 'Order not found.' };
    if (currentUser.role !== 'worker' && currentUser.role !== 'admin') {
      return { ok: false, error: 'Unauthorized.' };
    }
    if (order.cashStatus === 'recorded' && status === 'recorded') {
      return { ok: true };
    }
    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId ? { ...o, cashStatus: status, cashCollectedPaise: amountPaise } : o
      )
    );
    appendAudit(currentUser, `CASH_${status.toUpperCase()}`, order.orderCode, 'success');
    return { ok: true };
  };

  // Admin Actions
  const toggleUserStatus = (userId: string): ActionResult => {
    if (currentUser.role !== 'admin') return { ok: false, error: 'Admin role required.' };
    if (userId === currentUser.id) return { ok: false, error: 'Cannot suspend own admin session.' };
    const target = users.find((u) => u.id === userId);
    if (!target) return { ok: false, error: 'User not found.' };
    const nextStatus = target.status === 'active' ? 'suspended' : 'active';
    setUsers((prev) => prev.map((u) => (u.id === userId ? { ...u, status: nextStatus } : u)));
    appendAudit(currentUser, `USER_${nextStatus.toUpperCase()}`, target.publicId, 'success');
    return { ok: true };
  };

  const approveWorker = async (userId: string): Promise<ActionResult<User>> => {
    if (currentUser.role !== 'admin') return { ok: false, error: 'Admin role required.' };
    try {
      const updated = await apiRequest<User>(`/admin/users/${encodeURIComponent(userId)}/status`, {
        method: 'PATCH',
        body: { status: 'active' },
        authenticated: true,
      });
      setUsers((previous) => previous.map((user) => (user.id === userId ? updated : user)));
      appendAudit(currentUser, 'WORKER_APPROVED', updated.publicId, 'success');
      return { ok: true, data: updated };
    } catch (error) {
      return { ok: false, error: getErrorMessage(error) };
    }
  };

  const toggleRestaurantActive = (restaurantId: string): ActionResult => {
    if (currentUser.role !== 'admin') return { ok: false, error: 'Admin role required.' };
    const target = restaurants.find((r) => r.id === restaurantId);
    if (!target) return { ok: false, error: 'Restaurant not found.' };
    setRestaurants((prev) =>
      prev.map((r) => (r.id === restaurantId ? { ...r, active: !r.active } : r))
    );
    appendAudit(
      currentUser,
      target.active ? 'RESTAURANT_DEACTIVATED' : 'RESTAURANT_ACTIVATED',
      target.name,
      'success'
    );
    return { ok: true };
  };

  const retryWorkerAssignment = (orderId: string): ActionResult => {
    if (currentUser.role !== 'admin') return { ok: false, error: 'Admin role required.' };
    const order = orders.find((o) => o.id === orderId);
    if (!order) return { ok: false, error: 'Order not found.' };
    const availableWorker = users.find(
      (u) => u.tenantId === order.tenantId && u.role === 'worker' && u.status === 'active'
    );
    if (!availableWorker) {
      appendAudit(currentUser, 'WORKER_RETRY_FAILED', order.orderCode, 'failed', 'No active worker');
      return { ok: false, error: 'No active delivery worker available in this campus tenant.' };
    }
    setOrders((prev) =>
      prev.map((o) =>
        o.id === orderId
          ? {
              ...o,
              fulfillmentStatus: 'assigned',
              assignedWorkerId: availableWorker.id,
              pendingAssignmentReason: undefined,
            }
          : o
      )
    );
    appendAudit(currentUser, 'WORKER_ASSIGNED_RETRY', order.orderCode, 'success');
    return { ok: true };
  };

  const setExtraChargePaise = (paise: number): ActionResult => {
    if (currentUser.role !== 'admin') return { ok: false, error: 'Admin role required.' };
    if (paise < 0 || !Number.isFinite(paise)) {
      return { ok: false, error: 'Extra charge must be non-negative.' };
    }
    const clean = Math.round(paise);
    setExtraChargeByTenant((prev) => ({ ...prev, [activeTenant.id]: clean }));
    appendAudit(currentUser, 'EXTRA_CHARGE_UPDATED', `${clean} paise`, 'success');
    return { ok: true };
  };

  const updateAd = (
    adId: string,
    updates: Partial<Pick<CampusAd, 'kicker' | 'headline' | 'body' | 'ctaLabel' | 'active'>>
  ): ActionResult => {
    if (currentUser.role !== 'admin') return { ok: false, error: 'Admin role required.' };
    setAds((prev) => prev.map((a) => (a.id === adId ? { ...a, ...updates } : a)));
    appendAudit(currentUser, 'AD_UPDATED', adId, 'success');
    return { ok: true };
  };

  const resolveSupportIssue = (issueId: string): ActionResult => {
    if (currentUser.role !== 'admin') return { ok: false, error: 'Admin role required.' };
    setIssues((prev) => prev.map((i) => (i.id === issueId ? { ...i, status: 'resolved' } : i)));
    appendAudit(currentUser, 'ISSUE_RESOLVED', issueId, 'success');
    return { ok: true };
  };

  const value: RitualsContextValue = {
    nowMs,
    tenants,
    tenantsLoading,
    tenantLoadError,
    selectedTenantId: activeTenant.id,
    setSelectedTenantId: selectTenant,
    retryLoadTenants: () => {
      void loadTenants();
    },
    catalogLoading,
    catalogError,
    adminUsersLoading,
    adminUsersError,
    retryLoadAdminUsers: () => {
      void loadAdminUsers();
    },
    session,
    currentUser,
    activeTenant,
    customerTab,
    setCustomerTab,
    managerTab,
    setManagerTab,
    workerTab,
    setWorkerTab,
    adminTab,
    setAdminTab,
    selectedRestaurantId,
    setSelectedRestaurantId,
    users,
    tenantUsers,
    restaurants,
    tenantRestaurants,
    products,
    tenantProducts,
    follows,
    tenantFollows,
    groups,
    eligibleGroups,
    orders,
    customerOrders,
    notifications,
    userNotifications,
    unreadCount,
    ads,
    activeTenantAd,
    issues,
    tenantIssues,
    auditEvents,
    tenantAuditEvents,
    extraChargePaise,
    cart,
    registerWithEmail,
    registerWorkerWithEmail,
    bootstrapAdmin,
    requestLoginOtp,
    resendEmailOtp,
    verifyEmailOtp,
    logout,
    lookupPublicProfile,
    toggleFollow,
    setCartRestaurant,
    setCartMode,
    setCartMeetingPoint,
    updateCartQty,
    clearCart,
    validateCartBeforeCheckout,
    acceptPriceChanges,
    checkoutCart,
    createGroup,
    joinGroupWithCart,
    resolveHostAloneGroup,
    confirmReadyGroup,
    markNotificationsRead,
    submitSupportIssue,
    createProduct,
    updateProduct,
    markOrderPacked,
    markOrderComing,
    verifyDeliveryOtp,
    recordCashCollection,
    toggleUserStatus,
    approveWorker,
    toggleRestaurantActive,
    retryWorkerAssignment,
    setExtraChargePaise,
    updateAd,
    resolveSupportIssue,
  };

  return <RitualsContext.Provider value={value}>{children}</RitualsContext.Provider>;
};

export function useRituals(): RitualsContextValue {
  const ctx = useContext(RitualsContext);
  if (!ctx) throw new Error('useRituals must be used inside RitualsProvider');
  return ctx;
}

export function getRoleDefaultLabel(role: UserRole): string {
  switch (role) {
    case 'customer':
      return 'Student';
    case 'manager':
      return 'Restaurant Manager';
    case 'worker':
      return 'Delivery Worker';
    case 'admin':
      return 'Admin';
  }
}
