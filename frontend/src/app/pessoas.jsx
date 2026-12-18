import { useEffect, useState } from 'react';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import ActionModal from '../components/ActionModal.jsx';
import FilterList from '../components/FilterList.jsx';
import Header from '../components/Header.jsx';
import PaginationControl from '../components/PaginationControl.jsx';
import { clientesService, fornecedoresService } from './services/api.js';
import { buildPessoaFields, initialPessoaForm } from './services/baseForms.js';
import { FILTER_OPTIONS_PEOPLE } from './services/filters.js';
import { colors } from './styles/colors.js';

const DEFAULT_PER_PAGE = 10;

const TABS = [
  { key: 'clientes', label: 'Clientes', singular: 'Cliente', service: clientesService },
  { key: 'fornecedores', label: 'Fornecedores', singular: 'Fornecedor', service: fornecedoresService },
];

const normalizeValue = (value) =>
  String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

const toForm = (item) => ({
  nome: item?.nome ?? '',
  telefone: item?.telefone ?? '',
  email: item?.email ?? '',
  documento: item?.documento ?? '',
  endereco: item?.endereco ?? '',
});

export default function Pessoas() {
  const router = useRouter();
  const { shortcut } = useLocalSearchParams();
  const [activeTab, setActiveTab] = useState(
    shortcut === 'Fornecedores' ? 'fornecedores' : 'clientes'
  );
  const [people, setPeople] = useState([]);
  const [counts, setCounts] = useState({ clientes: null, fornecedores: null });
  const [loading, setLoading] = useState(false);

  const [currentPage, setCurrentPage] = useState(1);
  const [perPage, setPerPage] = useState(DEFAULT_PER_PAGE);

  const [selectedField, setSelectedField] = useState('nome');
  const [searchValue, setSearchValue] = useState('');

  const [isCreateVisible, setIsCreateVisible] = useState(false);
  const [isCreating, setIsCreating] = useState(false);
  const [createForm, setCreateForm] = useState(initialPessoaForm);

  const [selectedPerson, setSelectedPerson] = useState(null);
  const [isDetailsVisible, setIsDetailsVisible] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [detailsForm, setDetailsForm] = useState(initialPessoaForm);

  const tab = TABS.find((item) => item.key === activeTab) ?? TABS[0];

  useEffect(() => {
    if (shortcut === 'Fornecedores') setActiveTab('fornecedores');
    else if (shortcut === 'Clientes') setActiveTab('clientes');
  }, [shortcut]);

  useEffect(() => {
    loadData();
  }, [activeTab]);

  const loadData = async () => {
    setLoading(true);
    try {
      // Segue a paginação { results, next } até esgotar, para busca/paginação locais.
      const items = [];
      let pageToLoad = 1;
      let hasNext = true;
      while (hasNext) {
        const res = await tab.service.list({ page: pageToLoad });
        const rawData = res.data.results ?? res.data;
        if (Array.isArray(rawData)) items.push(...rawData);
        hasNext = Boolean(res.data.next);
        pageToLoad += 1;
      }
      setPeople(items);
      setCounts((current) => ({ ...current, [tab.key]: items.length }));
      setCurrentPage(1);
    } catch (err) {
      console.log(`Erro ao carregar ${tab.label}:`, err);
      Alert.alert('Erro', `Não foi possível carregar os ${tab.label.toLowerCase()}.`);
    } finally {
      setLoading(false);
    }
  };

  const handleSelectTab = (key) => {
    if (key === activeTab) return;
    setPeople([]);
    setCurrentPage(1);
    setActiveTab(key);
  };

  const filteredData = searchValue.trim()
    ? people.filter((item) =>
        normalizeValue(item[selectedField]).includes(normalizeValue(searchValue))
      )
    : people;

  const totalPages = Math.max(1, Math.ceil(filteredData.length / perPage));
  const safePage = Math.min(currentPage, totalPages);
  const paginatedData = filteredData.slice((safePage - 1) * perPage, safePage * perPage);

  const handleOpenCreate = () => {
    setCreateForm(initialPessoaForm);
    setIsCreateVisible(true);
  };

  const handleCloseCreate = () => {
    setCreateForm(initialPessoaForm);
    setIsCreateVisible(false);
  };

  const handleCreateFieldChange = (field, value) => {
    setCreateForm((current) => ({ ...current, [field]: value }));
  };

  const handleCreatePerson = async () => {
    if (!createForm.nome?.trim()) {
      Alert.alert('Campo obrigatório', 'Preencha o nome.');
      return;
    }

    try {
      setIsCreating(true);
      const res = await tab.service.create({
        nome: createForm.nome.trim(),
        telefone: createForm.telefone,
        email: createForm.email,
        documento: createForm.documento,
        endereco: createForm.endereco,
      });
      setPeople((prev) => [res.data, ...prev]);
      setCounts((current) => ({
        ...current,
        [tab.key]: (current[tab.key] ?? people.length) + 1,
      }));
      handleCloseCreate();
    } catch (error) {
      Alert.alert('Erro', `Não foi possível cadastrar o ${tab.singular.toLowerCase()}.`);
    } finally {
      setIsCreating(false);
    }
  };

  const openDetailsModal = (item) => {
    setSelectedPerson(item);
    setDetailsForm(toForm(item));
    setIsEditing(false);
    setIsDetailsVisible(true);
  };

  const closeDetailsModal = () => {
    setIsDetailsVisible(false);
    setIsEditing(false);
    setSelectedPerson(null);
  };

  const handleChangeDetailField = (field, value) => {
    setDetailsForm((current) => ({ ...current, [field]: value }));
  };

  const handleSaveChanges = async () => {
    if (!selectedPerson) return;
    if (!detailsForm.nome?.trim()) {
      Alert.alert('Campo obrigatório', 'Preencha o nome.');
      return;
    }
    try {
      setIsSaving(true);
      const res = await tab.service.patch(selectedPerson.id, {
        nome: detailsForm.nome.trim(),
        telefone: detailsForm.telefone,
        email: detailsForm.email,
        documento: detailsForm.documento,
        endereco: detailsForm.endereco,
      });
      setPeople((current) =>
        current.map((item) => (String(item.id) === String(selectedPerson.id) ? res.data : item))
      );
      setSelectedPerson(res.data);
      setDetailsForm(toForm(res.data));
      setIsEditing(false);
    } catch (error) {
      Alert.alert('Erro', 'Não foi possível salvar as alterações.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeletePerson = () => {
    if (!selectedPerson) return;

    Alert.alert(
      'Confirmar Exclusão',
      `Tem certeza que deseja excluir ${tab.singular.toLowerCase()} "${selectedPerson.nome}"?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Excluir',
          style: 'destructive',
          onPress: async () => {
            try {
              setIsDeleting(true);
              await tab.service.delete(selectedPerson.id);
              setPeople((current) =>
                current.filter((item) => String(item.id) !== String(selectedPerson.id))
              );
              setCounts((current) => ({
                ...current,
                [tab.key]: Math.max(0, (current[tab.key] ?? people.length) - 1),
              }));
              closeDetailsModal();
            } catch (error) {
              console.error(`Erro ao deletar ${tab.singular.toLowerCase()}:`, error);
              const msg =
                error.response?.data?.detail ||
                `Não foi possível excluir este ${tab.singular.toLowerCase()}. Verifique se ele está vinculado a alguma Ordem de Serviço.`;
              Alert.alert('Erro', msg);
            } finally {
              setIsDeleting(false);
            }
          },
        },
      ]
    );
  };

  const renderItem = ({ item }) => (
    <Pressable style={styles.personCard} onPress={() => openDetailsModal(item)}>
      <View style={styles.iconContainer}>
        <Text style={styles.iconText}>{item.nome?.charAt(0).toUpperCase() || 'P'}</Text>
      </View>
      <View style={styles.personInfo}>
        <Text style={styles.nome} numberOfLines={1}>{item.nome}</Text>
        <Text style={styles.meta} numberOfLines={1}>
          {[item.telefone, item.email].filter(Boolean).join(' · ') || 'Sem contato'}
        </Text>
        {item.documento ? <Text style={styles.meta}>Documento: {item.documento}</Text> : null}
      </View>
    </Pressable>
  );

  const renderHeader = () => (
    <View>
      <Pressable
        onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
        style={({ pressed }) => [styles.backButton, pressed && styles.actionButtonPressed]}
      >
        <Ionicons name="arrow-back" size={24} color={colors.primary} />
        <Text style={styles.backButtonText}>Voltar</Text>
      </Pressable>
      <Text style={styles.subtitle}>GESTÃO DE PESSOAS</Text>
      <Text style={styles.title}>Clientes e Fornecedores</Text>

      <View style={styles.tabsContainer}>
        {TABS.map((item) => {
          const isActive = item.key === activeTab;
          return (
            <Pressable
              key={item.key}
              onPress={() => handleSelectTab(item.key)}
              style={[styles.tabButton, isActive && styles.tabButtonActive]}
            >
              <Text style={[styles.tabButtonText, isActive && styles.tabButtonTextActive]}>
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      <Pressable style={styles.createButton} onPress={handleOpenCreate}>
        <Text style={styles.createButtonText}>Novo {tab.singular}</Text>
      </Pressable>

      <View style={styles.cardsContainer}>
        <View style={[styles.statCard, styles.blueBorder]}>
          <Text style={styles.cardNumber}>{counts.clientes ?? '—'}</Text>
          <Text style={styles.cardLabel}>Total de Clientes</Text>
        </View>
        <View style={[styles.statCard, styles.greenBorder]}>
          <Text style={styles.cardNumber}>{counts.fornecedores ?? '—'}</Text>
          <Text style={styles.cardLabel}>Total de Fornecedores</Text>
        </View>
      </View>

      <Text style={styles.sectionTitle}>{tab.label} Cadastrados</Text>
      <FilterList
        selectedField={selectedField}
        searchValue={searchValue}
        onSelectField={setSelectedField}
        onSearchChange={setSearchValue}
        filterOptions={FILTER_OPTIONS_PEOPLE}
      />
      <PaginationControl
        currentPage={safePage}
        totalItems={filteredData.length}
        itemsPerPage={perPage}
        onPageChange={setCurrentPage}
        onItemsPerPageChange={(v) => {
          setPerPage(v);
          setCurrentPage(1);
        }}
      />
    </View>
  );

  return (
    <View style={styles.container}>
      <Header />
      <FlatList
        data={paginatedData}
        renderItem={renderItem}
        keyExtractor={(item) => String(item.id)}
        ListHeaderComponent={renderHeader}
        ListFooterComponent={() =>
          loading && <ActivityIndicator style={{ padding: 20 }} color={colors.accent} />
        }
        ListEmptyComponent={() =>
          !loading && (
            <Text style={styles.emptyText}>
              Nenhum {tab.singular.toLowerCase()} encontrado.
            </Text>
          )
        }
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
      />

      <ActionModal
        visible={isDetailsVisible}
        title={`Detalhes do ${tab.singular}`}
        fields={buildPessoaFields()}
        values={detailsForm}
        isEditing={isEditing}
        isSaving={isSaving}
        isDeleting={isDeleting}
        canDelete={true}
        onClose={closeDetailsModal}
        onDelete={handleDeletePerson}
        onSave={handleSaveChanges}
        onEdit={() => setIsEditing(true)}
        onChangeField={handleChangeDetailField}
      />

      <ActionModal
        visible={isCreateVisible}
        title={`Novo ${tab.singular}`}
        fields={buildPessoaFields()}
        values={createForm}
        isEditing={true}
        isCreatingItem={true}
        isSaving={isCreating}
        saveLabel={`Cadastrar ${tab.singular}`}
        onClose={handleCloseCreate}
        onSave={handleCreatePerson}
        onChangeField={handleCreateFieldChange}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  listContent: { padding: 16, paddingBottom: 40 },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 10,
    alignSelf: 'flex-start',
  },
  backButtonText: {
    color: colors.primary,
    fontSize: 14,
    fontWeight: '600',
  },
  actionButtonPressed: {
    opacity: 0.7,
  },
  subtitle: { fontSize: 12, color: colors.muted, marginBottom: 4, fontWeight: '600' },
  title: { fontSize: 26, fontWeight: 'bold', color: colors.primary, marginBottom: 16 },
  tabsContainer: { flexDirection: 'row', gap: 8, marginBottom: 16 },
  tabButton: {
    flex: 1,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: colors.surface,
  },
  tabButtonActive: {
    borderColor: colors.accent,
    backgroundColor: colors.accentSoft,
  },
  tabButtonText: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.slate,
  },
  tabButtonTextActive: {
    color: colors.accent,
  },
  createButton: { backgroundColor: colors.primary, borderRadius: 12, padding: 14, alignItems: 'center', marginBottom: 20 },
  createButtonText: { color: colors.surface, fontWeight: '700' },
  cardsContainer: { gap: 12, marginBottom: 20 },
  statCard: { backgroundColor: colors.surface, borderRadius: 12, padding: 16, borderLeftWidth: 4 },
  blueBorder: { borderLeftColor: colors.accent },
  greenBorder: { borderLeftColor: colors.success },
  cardNumber: { fontSize: 22, fontWeight: 'bold', color: colors.primary },
  cardLabel: { fontSize: 12, color: colors.muted },
  sectionTitle: { fontSize: 18, fontWeight: '700', color: colors.text, marginBottom: 10 },
  personCard: { backgroundColor: colors.surface, borderRadius: 12, padding: 12, marginBottom: 10, flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconContainer: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.soft, alignItems: 'center', justifyContent: 'center' },
  iconText: { color: colors.primary, fontWeight: 'bold', fontSize: 18 },
  personInfo: { flex: 1 },
  nome: { fontSize: 16, fontWeight: '700', color: colors.text },
  meta: { fontSize: 13, color: colors.muted },
  emptyText: { textAlign: 'center', padding: 20, color: colors.muted },
});
