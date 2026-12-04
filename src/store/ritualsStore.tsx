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
  Product,
  Restaurant,
  SupportIssue,
  Tenant,
  User,
  UserRole,
  WorkerTab,
} from '../types/rituals';
import {
  apiRequest,
  clearAuthTokens,
  getAccessToken,
  getRefreshToken,
  saveAuthTokens,
} from '../utils/api';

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
  dataLoadError: string;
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
  logout: () => Promise<void>;

  // Profile & Social Graph
  lookupPublicProfile: (exactPublicId: string) => Promise<ActionResult<User | null>>;
  toggleFollow: (targetUserId: string) => Promise<ActionResult>;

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
  checkoutCart: (idempotencyKey: string) => Promise<ActionResult<Order>>;

  // Groups
  createGroup: (restaurantId: string, meetingPoint: string, deadlineMins: number) => Promise<ActionResult<GroupOrder>>;
  joinGroupWithCart: (groupId: string) => ActionResult;
  resolveHostAloneGroup: (groupId: string, action: 'convert_solo' | 'cancel') => Promise<ActionResult<Order>>;
  confirmReadyGroup: (groupId: string) => Promise<ActionResult<Order>>;

  // Orders & Support
  markNotificationsRead: () => Promise<ActionResult>;
  submitSupportIssue: (orderCode: string, description: string) => Promise<ActionResult<SupportIssue>>;

  // Manager Actions
  createProduct: (restaurantId: string, name: string, description: string, pricePaise: number) => Promise<ActionResult<Product>>;
  updateProduct: (productId: string, updates: Partial<Pick<Product, 'name' | 'description' | 'pricePaise' | 'active'>>) => Promise<ActionResult<Product>>;
  markOrderPacked: (orderId: string) => Promise<ActionResult<Order>>;

  // Worker Actions
  markOrderComing: (orderId: string) => Promise<ActionResult<Order>>;
  verifyDeliveryOtp: (orderId: string, enteredOtp: string) => Promise<ActionResult<Order>>;
  recordCashCollection: (orderId: string, status: 'recorded' | 'disputed', amountPaise: number) => Promise<ActionResult<Order>>;

  // Admin Actions
  toggleUserStatus: (userId: string) => Promise<ActionResult<User>>;
  approveWorker: (userId: string) => Promise<ActionResult<User>>;
  toggleRestaurantActive: (restaurantId: string) => Promise<ActionResult<Restaurant>>;
  retryWorkerAssignment: (orderId: string) => Promise<ActionResult<Order>>;
  setExtraChargePaise: (paise: number) => Promise<ActionResult<number>>;
  updateAd: (adId: string, updates: Partial<Pick<CampusAd, 'kicker' | 'headline' | 'body' | 'ctaLabel' | 'active'>>) => Promise<ActionResult<CampusAd>>;
  resolveSupportIssue: (issueId: string) => Promise<ActionResult<SupportIssue>>;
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

export const RitualsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [tenants, setTenants] = useState<Tenant[]>([]);
  const [selectedTenantId, setSelectedTenantIdState] = useState('');
  const [tenantsLoading, setTenantsLoading] = useState(true);
  const [tenantLoadError, setTenantLoadError] = useState('');
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [catalogError, setCatalogError] = useState('');
  const [dataLoadError, setDataLoadError] = useState('');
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
  const [cartOwnerId, setCartOwnerId] = useState('');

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
        if (currentUser.role !== 'admin') {
          setRestaurants(data.restaurants);
        }
        if (currentUser.role === 'customer' || currentUser.role === 'worker') {
          setProducts(data.products);
        }
        if (session.authenticated) {
          if (currentUser.role !== 'admin') {
            setAds(data.activeAd ? [data.activeAd] : []);
          }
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
              restaurantId: previous.restaurantId || firstRestaurant.id,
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
  }, [activeTenant.id, currentUser.role, session.authenticated, session.userId, session.tenantId, tenantsLoading]);

  useEffect(() => {
    if (!session.authenticated || currentUser.role !== 'customer') {
      setCartOwnerId('');
      return;
    }

    let active = true;
    setCartOwnerId('');
    void apiRequest<CartState>('/cart', { authenticated: true })
      .then((savedCart) => {
        if (!active) return;
        setCart({
          restaurantId: savedCart.restaurantId,
          mode: savedCart.mode,
          groupId: savedCart.groupId,
          meetingPoint: savedCart.meetingPoint,
          items: savedCart.items,
          lastValidatedPriceSnapshot: savedCart.lastValidatedPriceSnapshot,
        });
        setCartOwnerId(session.userId);
      })
      .catch((error: unknown) => {
        if (active) setDataLoadError(getErrorMessage(error));
      });

    return () => {
      active = false;
    };
  }, [currentUser.role, session.authenticated, session.userId]);

  useEffect(() => {
    if (
      !session.authenticated ||
      currentUser.role !== 'customer' ||
      cartOwnerId !== session.userId
    ) {
      return;
    }

    let active = true;
    const timer = window.setTimeout(() => {
      void apiRequest<CartState>('/cart', {
        method: 'PUT',
        body: cart,
        authenticated: true,
      }).catch((error: unknown) => {
        if (active) setDataLoadError(getErrorMessage(error));
      });
    }, 250);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [cart, cartOwnerId, currentUser.role, session.authenticated, session.userId]);

  useEffect(() => {
    if (session.authenticated && currentUser.role === 'admin') {
      void loadAdminUsers();
    }
  }, [session.authenticated, session.userId, currentUser.role, loadAdminUsers]);

  useEffect(() => {
    if (!session.authenticated || !currentUser.id) return;
    let active = true;
    setDataLoadError('');

    const tasks: Promise<void>[] = [
      apiRequest<AppNotification[]>('/notifications', { authenticated: true }).then((data) => {
        if (active) setNotifications(data);
      }),
    ];

    if (currentUser.role === 'customer') {
      tasks.push(
        apiRequest<{ following: Array<Pick<User, 'id' | 'publicId' | 'name' | 'initials' | 'tenantId'>>; edges: FollowEdge[] }>(
          '/follows',
          { authenticated: true }
        ).then(({ following, edges }) => {
          if (!active) return;
          setFollows(edges);
          const profiles: User[] = following.map((profile) => ({
            ...profile,
            email: '',
            role: 'customer',
            status: 'active',
            emailVerified: true,
          }));
          setUsers([currentUser, ...profiles.filter((profile) => profile.id !== currentUser.id)]);
        }),
        apiRequest<GroupOrder[]>('/groups', { authenticated: true }).then((data) => {
          if (active) setGroups(data);
        }),
        apiRequest<Order[]>('/orders', { authenticated: true }).then((data) => {
          if (active) setOrders(data);
        })
      );
    } else if (currentUser.role === 'manager') {
      tasks.push(
        apiRequest<Product[]>('/manager/products', { authenticated: true }).then((data) => {
          if (active) setProducts(data);
        }),
        apiRequest<Order[]>('/manager/orders', { authenticated: true }).then((data) => {
          if (active) setOrders(data);
        })
      );
    } else if (currentUser.role === 'worker') {
      tasks.push(
        apiRequest<Order[]>('/worker/orders', { authenticated: true }).then((data) => {
          if (active) setOrders(data);
        })
      );
    } else if (currentUser.role === 'admin') {
      tasks.push(
        apiRequest<{
          users: User[];
          restaurants: Restaurant[];
          pendingOrders: Order[];
          extraChargePaise: number;
          ads: CampusAd[];
          issues: SupportIssue[];
          auditEvents: AuditEvent[];
        }>('/admin/overview', { authenticated: true }).then((data) => {
          if (!active) return;
          setUsers(data.users);
          setRestaurants(data.restaurants);
          setOrders(data.pendingOrders);
          setExtraChargeByTenant((previous) => ({
            ...previous,
            [currentUser.tenantId]: data.extraChargePaise,
          }));
          setAds(data.ads);
          setIssues(data.issues);
          setAuditEvents(data.auditEvents);
        })
      );
    }

    void Promise.all(tasks).catch((error: unknown) => {
      if (active) setDataLoadError(getErrorMessage(error));
    });

    return () => {
      active = false;
    };
  }, [currentUser.id, currentUser.role, currentUser.tenantId, session.authenticated, session.userId]);

  const extraChargePaise = extraChargeByTenant[activeTenant.id] ?? 0;

  // The backend worker persists deadline transitions; the client only advances the clock.
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowMs(Date.now());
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
    ).map((group) =>
      group.status === 'open' && nowMs >= group.deadlineUtcMs
        ? { ...group, status: 'closed_awaiting_host' as const }
        : group
    );
  }, [groups, tenantFollows, currentUser.id, activeTenant.id, nowMs]);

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

  const logout = async () => {
    try {
      if (getAccessToken()) {
        await apiRequest('/auth/logout', {
          method: 'POST',
          body: { refreshToken: getRefreshToken() ?? undefined },
          authenticated: true,
        });
      }
    } catch (error) {
      setTenantLoadError(`Could not revoke the server session: ${getErrorMessage(error)}`);
    } finally {
      clearAuthTokens();
      setUsers([]);
      setFollows([]);
      setRestaurants([]);
      setProducts([]);
      setGroups([]);
      setOrders([]);
      setNotifications([]);
      setAds([]);
      setIssues([]);
      setAuditEvents([]);
      setExtraChargeByTenant({});
      setCartOwnerId('');
      setDataLoadError('');
      setCart({
        restaurantId: '',
        mode: 'individual',
        meetingPoint: '',
        items: [],
        lastValidatedPriceSnapshot: {},
      });
      setSession({ authenticated: false, userId: '', tenantId: '', jwtExpiresAtMs: 0 });
    }
  };

  const lookupPublicProfile = async (
    exactPublicId: string
  ): Promise<ActionResult<User | null>> => {
    const publicId = exactPublicId.trim();
    if (!publicId) return { ok: true, data: null };
    try {
      const profile = await apiRequest<
        Pick<User, 'id' | 'publicId' | 'name' | 'initials' | 'tenantId'> | null
      >(`/users/lookup?publicId=${encodeURIComponent(publicId)}`, { authenticated: true });
      if (!profile) return { ok: true, data: null };
      const user: User = {
        ...profile,
        email: '',
        role: 'customer',
        status: 'active',
        emailVerified: true,
      };
      setUsers((previous) =>
        previous.some((item) => item.id === user.id) ? previous : [...previous, user]
      );
      return { ok: true, data: user };
    } catch (error) {
      return { ok: false, error: getErrorMessage(error) };
    }
  };

  const toggleFollow = async (targetUserId: string): Promise<ActionResult> => {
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
    try {
      if (existing) {
        await apiRequest(`/follows/${encodeURIComponent(targetUserId)}`, {
          method: 'DELETE',
          authenticated: true,
        });
        setFollows((previous) => previous.filter((edge) => edge.id !== existing.id));
      } else {
        const edge = await apiRequest<FollowEdge>('/follows', {
          method: 'POST',
          body: { targetUserId },
          authenticated: true,
        });
        setFollows((previous) => [...previous, edge]);
      }
      return { ok: true };
    } catch (error) {
      return { ok: false, error: getErrorMessage(error) };
    }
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

  const checkoutCart = async (idempotencyKey: string): Promise<ActionResult<Order>> => {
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

    if (!restaurants.some((r) => r.id === cart.restaurantId && r.active)) {
      return { ok: false, error: 'Selected restaurant is currently inactive.' };
    }

    try {
      const items = cart.items.map((item) => ({
        productId: item.productId,
        name: item.name,
        qty: item.qty,
        expectedPricePaise: item.unitPricePaise,
      }));

      if (cart.mode === 'group') {
        if (!cart.groupId) return { ok: false, error: 'Select a group before joining it.' };
        const group = await apiRequest<GroupOrder>(
          `/groups/${encodeURIComponent(cart.groupId)}/join`,
          { method: 'POST', body: { items }, authenticated: true }
        );
        setGroups((previous) => [
          group,
          ...previous.filter((item) => item.id !== group.id),
        ]);
        setCart((previous) => ({ ...previous, items: [] }));
        return { ok: true };
      }

      const order = await apiRequest<Order>('/orders/individual', {
        method: 'POST',
        body: {
          restaurantId: cart.restaurantId,
          meetingPoint: cart.meetingPoint.trim() || 'North Gate Hostel',
          items,
          idempotencyKey,
        },
        authenticated: true,
      });
      setOrders((previous) => [order, ...previous.filter((item) => item.id !== order.id)]);
      setCart((previous) => ({ ...previous, items: [] }));
      return { ok: true, data: order };
    } catch (error) {
      return { ok: false, error: getErrorMessage(error) };
    }
  };

  const createGroup = async (
    restaurantId: string,
    meetingPoint: string,
    deadlineMins: number
  ): Promise<ActionResult<GroupOrder>> => {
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

    const initialItems =
      cart.restaurantId === restaurant.id
        ? cart.items.map(({ productId, name, unitPricePaise, qty }) => ({
            productId,
            name,
            unitPricePaise,
            qty,
          }))
        : [];
    try {
      const group = await apiRequest<GroupOrder>('/groups', {
        method: 'POST',
        body: { restaurantId, meetingPoint: cleanPoint, deadlineMins, initialItems },
        authenticated: true,
      });
      setGroups((previous) => [group, ...previous.filter((item) => item.id !== group.id)]);
      if (initialItems.length > 0) {
        setCart((previous) => ({ ...previous, items: [] }));
      }
      return { ok: true, data: group };
    } catch (error) {
      return { ok: false, error: getErrorMessage(error) };
    }
  };

  const joinGroupWithCart = (groupId: string): ActionResult => {
    const target = groups.find((g) => g.id === groupId && g.tenantId === activeTenant.id);
    if (!target) {
      return { ok: false, error: 'Group not found in your campus tenant.' };
    }
    if (target.status !== 'open' || nowMs >= target.deadlineUtcMs) {
      return { ok: false, error: 'Group has already closed at its deadline.' };
    }
    const existingItems =
      target.participants.find((participant) => participant.userId === currentUser.id)?.items ?? [];
    setCart((prev) => ({
      ...prev,
      restaurantId: target.restaurantId,
      mode: 'group',
      groupId: target.id,
      meetingPoint: target.meetingPoint,
      items:
        existingItems.length > 0
          ? existingItems
          : prev.restaurantId === target.restaurantId
            ? prev.items
            : [],
    }));
    setSelectedRestaurantId(target.restaurantId);
    return { ok: true };
  };

  const resolveHostAloneGroup = async (
    groupId: string,
    action: 'convert_solo' | 'cancel'
  ): Promise<ActionResult<Order>> => {
    const group = groups.find((g) => g.id === groupId);
    if (!group || group.hostUserId !== currentUser.id) {
      return { ok: false, error: 'Only the group host can resolve closure.' };
    }
    try {
      const result = await apiRequest<{ group: GroupOrder; order?: Order }>(
        `/groups/${encodeURIComponent(groupId)}/resolve`,
        { method: 'POST', body: { action }, authenticated: true }
      );
      setGroups((previous) =>
        previous.map((item) => (item.id === groupId ? result.group : item))
      );
      if (result.order) {
        setOrders((previous) => [
          result.order!,
          ...previous.filter((item) => item.id !== result.order!.id),
        ]);
      }
      return { ok: true, ...(result.order ? { data: result.order } : {}) };
    } catch (error) {
      return { ok: false, error: getErrorMessage(error) };
    }
  };

  const confirmReadyGroup = async (groupId: string): Promise<ActionResult<Order>> => {
    const group = groups.find((g) => g.id === groupId);
    if (!group) return { ok: false, error: 'Group not found.' };
    if (group.hostUserId !== currentUser.id) {
      return { ok: false, error: 'Only the host can finalize and confirm this group order.' };
    }
    if (group.status === 'confirmed') {
      return { ok: false, error: 'Group is already confirmed.' };
    }
    try {
      const order = await apiRequest<Order>(
        `/groups/${encodeURIComponent(groupId)}/confirm`,
        { method: 'POST', authenticated: true }
      );
      setGroups((previous) =>
        previous.map((item) =>
          item.id === groupId ? { ...item, status: 'confirmed' } : item
        )
      );
      setOrders((previous) => [order, ...previous.filter((item) => item.id !== order.id)]);
      return { ok: true, data: order };
    } catch (error) {
      return { ok: false, error: getErrorMessage(error) };
    }
  };

  const markNotificationsRead = async (): Promise<ActionResult> => {
    try {
      await apiRequest('/notifications/read', { method: 'POST', authenticated: true });
      setNotifications((previous) =>
        previous.map((notification) =>
          notification.recipientUserId === currentUser.id
            ? { ...notification, read: true }
            : notification
        )
      );
      return { ok: true };
    } catch (error) {
      const message = getErrorMessage(error);
      setDataLoadError(message);
      return { ok: false, error: message };
    }
  };

  const submitSupportIssue = async (
    orderCode: string,
    description: string
  ): Promise<ActionResult<SupportIssue>> => {
    if (!description.trim()) {
      return { ok: false, error: 'Describe the issue before submitting.' };
    }
    try {
      const issue = await apiRequest<SupportIssue>('/issues', {
        method: 'POST',
        body: { orderCode, description: description.trim() },
        authenticated: true,
      });
      setIssues((previous) => [issue, ...previous]);
      return { ok: true, data: issue };
    } catch (error) {
      return { ok: false, error: getErrorMessage(error) };
    }
  };

  // Manager Actions
  const createProduct = async (
    restaurantId: string,
    name: string,
    description: string,
    pricePaise: number
  ): Promise<ActionResult<Product>> => {
    if (currentUser.role !== 'manager' || currentUser.restaurantId !== restaurantId) {
      return { ok: false, error: 'Unauthorized: manager can only edit own restaurant.' };
    }
    if (!name.trim() || pricePaise <= 0) {
      return { ok: false, error: 'Provide item name and positive price.' };
    }
    try {
      const product = await apiRequest<Product>('/manager/products', {
        method: 'POST',
        body: { restaurantId, name: name.trim(), description: description.trim(), pricePaise },
        authenticated: true,
      });
      setProducts((previous) => [product, ...previous.filter((item) => item.id !== product.id)]);
      return { ok: true, data: product };
    } catch (error) {
      return { ok: false, error: getErrorMessage(error) };
    }
  };

  const updateProduct = async (
    productId: string,
    updates: Partial<Pick<Product, 'name' | 'description' | 'pricePaise' | 'active'>>
  ): Promise<ActionResult<Product>> => {
    const existing = products.find((p) => p.id === productId);
    if (!existing) return { ok: false, error: 'Product not found.' };
    if (currentUser.role !== 'manager' || currentUser.restaurantId !== existing.restaurantId) {
      return { ok: false, error: 'Unauthorized: cannot edit another restaurant catalog.' };
    }
    try {
      const product = await apiRequest<Product>(`/manager/products/${encodeURIComponent(productId)}`, {
        method: 'PATCH',
        body: updates,
        authenticated: true,
      });
      setProducts((previous) =>
        previous.map((item) => (item.id === productId ? product : item))
      );
      return { ok: true, data: product };
    } catch (error) {
      return { ok: false, error: getErrorMessage(error) };
    }
  };

  const markOrderPacked = async (orderId: string): Promise<ActionResult<Order>> => {
    const order = orders.find((o) => o.id === orderId);
    if (!order) return { ok: false, error: 'Order not found.' };
    if (currentUser.role !== 'manager' || currentUser.restaurantId !== order.restaurantId) {
      return { ok: false, error: 'Only owning restaurant manager can pack this order.' };
    }
    if (order.fulfillmentStatus !== 'confirmed') {
      return { ok: false, error: 'Only confirmed orders can transition to packed.' };
    }
    try {
      const updated = await apiRequest<Order>(
        `/manager/orders/${encodeURIComponent(orderId)}/pack`,
        { method: 'POST', authenticated: true }
      );
      setOrders((previous) =>
        previous.map((item) => (item.id === orderId ? updated : item))
      );
      return { ok: true, data: updated };
    } catch (error) {
      return { ok: false, error: getErrorMessage(error) };
    }
  };

  // Worker Actions
  const markOrderComing = async (orderId: string): Promise<ActionResult<Order>> => {
    const order = orders.find((o) => o.id === orderId);
    if (!order) return { ok: false, error: 'Order not found.' };
    if (currentUser.role !== 'worker' || order.assignedWorkerId !== currentUser.id) {
      return { ok: false, error: 'Only the assigned delivery worker can start delivery.' };
    }
    if (order.fulfillmentStatus !== 'assigned') {
      return { ok: false, error: 'Order must be in assigned state before coming.' };
    }
    try {
      const updated = await apiRequest<Order>(
        `/worker/orders/${encodeURIComponent(orderId)}/coming`,
        { method: 'POST', authenticated: true }
      );
      setOrders((previous) =>
        previous.map((item) => (item.id === orderId ? updated : item))
      );
      return { ok: true, data: updated };
    } catch (error) {
      return { ok: false, error: getErrorMessage(error) };
    }
  };

  const verifyDeliveryOtp = async (
    orderId: string,
    enteredOtp: string
  ): Promise<ActionResult<Order>> => {
    const order = orders.find((o) => o.id === orderId);
    if (!order) return { ok: false, error: 'Order not found.' };
    if (currentUser.role !== 'worker' || order.assignedWorkerId !== currentUser.id) {
      return { ok: false, error: 'Only assigned worker can verify handover OTP.' };
    }
    try {
      const updated = await apiRequest<Order>(
        `/worker/orders/${encodeURIComponent(orderId)}/verify-otp`,
        { method: 'POST', body: { otp: enteredOtp.trim() }, authenticated: true }
      );
      setOrders((previous) =>
        previous.map((item) => (item.id === orderId ? updated : item))
      );
      return { ok: true, data: updated };
    } catch (error) {
      try {
        const latest = await apiRequest<Order[]>('/worker/orders', { authenticated: true });
        setOrders(latest);
      } catch (refreshError) {
        setDataLoadError(getErrorMessage(refreshError));
      }
      return { ok: false, error: getErrorMessage(error) };
    }
  };

  const recordCashCollection = async (
    orderId: string,
    status: 'recorded' | 'disputed',
    amountPaise: number
  ): Promise<ActionResult<Order>> => {
    const order = orders.find((o) => o.id === orderId);
    if (!order) return { ok: false, error: 'Order not found.' };
    if (currentUser.role !== 'worker' && currentUser.role !== 'admin') {
      return { ok: false, error: 'Unauthorized.' };
    }
    try {
      const updated = await apiRequest<Order>(
        `/worker/orders/${encodeURIComponent(orderId)}/cash`,
        { method: 'POST', body: { status, amountPaise }, authenticated: true }
      );
      setOrders((previous) =>
        previous.map((item) => (item.id === orderId ? updated : item))
      );
      return { ok: true, data: updated };
    } catch (error) {
      return { ok: false, error: getErrorMessage(error) };
    }
  };

  // Admin Actions
  const toggleUserStatus = async (userId: string): Promise<ActionResult<User>> => {
    if (currentUser.role !== 'admin') return { ok: false, error: 'Admin role required.' };
    if (userId === currentUser.id) return { ok: false, error: 'Cannot suspend own admin session.' };
    const target = users.find((u) => u.id === userId);
    if (!target) return { ok: false, error: 'User not found.' };
    const nextStatus = target.status === 'active' ? 'suspended' : 'active';
    try {
      const updated = await apiRequest<User>(
        `/admin/users/${encodeURIComponent(userId)}/status`,
        { method: 'PATCH', body: { status: nextStatus }, authenticated: true }
      );
      setUsers((previous) => previous.map((user) => (user.id === userId ? updated : user)));
      return { ok: true, data: updated };
    } catch (error) {
      return { ok: false, error: getErrorMessage(error) };
    }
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
      return { ok: true, data: updated };
    } catch (error) {
      return { ok: false, error: getErrorMessage(error) };
    }
  };

  const toggleRestaurantActive = async (
    restaurantId: string
  ): Promise<ActionResult<Restaurant>> => {
    if (currentUser.role !== 'admin') return { ok: false, error: 'Admin role required.' };
    const target = restaurants.find((r) => r.id === restaurantId);
    if (!target) return { ok: false, error: 'Restaurant not found.' };
    try {
      const updated = await apiRequest<Restaurant>(
        `/admin/restaurants/${encodeURIComponent(restaurantId)}/active`,
        { method: 'PATCH', body: { active: !target.active }, authenticated: true }
      );
      setRestaurants((previous) =>
        previous.map((restaurant) => (restaurant.id === restaurantId ? updated : restaurant))
      );
      return { ok: true, data: updated };
    } catch (error) {
      return { ok: false, error: getErrorMessage(error) };
    }
  };

  const retryWorkerAssignment = async (orderId: string): Promise<ActionResult<Order>> => {
    if (currentUser.role !== 'admin') return { ok: false, error: 'Admin role required.' };
    const order = orders.find((o) => o.id === orderId);
    if (!order) return { ok: false, error: 'Order not found.' };
    try {
      const updated = await apiRequest<Order>(
        `/admin/orders/${encodeURIComponent(orderId)}/retry-assignment`,
        { method: 'POST', authenticated: true }
      );
      setOrders((previous) => previous.map((item) => (item.id === orderId ? updated : item)));
      return { ok: true, data: updated };
    } catch (error) {
      return { ok: false, error: getErrorMessage(error) };
    }
  };

  const setExtraChargePaise = async (paise: number): Promise<ActionResult<number>> => {
    if (currentUser.role !== 'admin') return { ok: false, error: 'Admin role required.' };
    if (paise < 0 || !Number.isFinite(paise)) {
      return { ok: false, error: 'Extra charge must be non-negative.' };
    }
    const clean = Math.round(paise);
    try {
      const result = await apiRequest<{ extraChargePaise: number }>('/admin/charges', {
        method: 'PUT',
        body: { extraChargePaise: clean },
        authenticated: true,
      });
      setExtraChargeByTenant((previous) => ({
        ...previous,
        [activeTenant.id]: result.extraChargePaise,
      }));
      return { ok: true, data: result.extraChargePaise };
    } catch (error) {
      return { ok: false, error: getErrorMessage(error) };
    }
  };

  const updateAd = async (
    adId: string,
    updates: Partial<Pick<CampusAd, 'kicker' | 'headline' | 'body' | 'ctaLabel' | 'active'>>
  ): Promise<ActionResult<CampusAd>> => {
    if (currentUser.role !== 'admin') return { ok: false, error: 'Admin role required.' };
    try {
      const updated = await apiRequest<CampusAd>(`/admin/ads/${encodeURIComponent(adId)}`, {
        method: 'PATCH',
        body: updates,
        authenticated: true,
      });
      setAds((previous) => previous.map((ad) => (ad.id === adId ? updated : ad)));
      return { ok: true, data: updated };
    } catch (error) {
      return { ok: false, error: getErrorMessage(error) };
    }
  };

  const resolveSupportIssue = async (
    issueId: string
  ): Promise<ActionResult<SupportIssue>> => {
    if (currentUser.role !== 'admin') return { ok: false, error: 'Admin role required.' };
    try {
      const updated = await apiRequest<SupportIssue>(
        `/admin/issues/${encodeURIComponent(issueId)}/resolve`,
        { method: 'PATCH', authenticated: true }
      );
      setIssues((previous) =>
        previous.map((issue) => (issue.id === issueId ? updated : issue))
      );
      return { ok: true, data: updated };
    } catch (error) {
      return { ok: false, error: getErrorMessage(error) };
    }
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
    dataLoadError,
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
