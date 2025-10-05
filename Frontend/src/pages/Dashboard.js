import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import Chart from 'chart.js/auto';
import '../styles/Dashboard.css';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import 'jspdf-autotable';
import axios from 'axios';

// NOTA: Este frontend se conecta a un backend que lee datos desde un archivo Excel
// El backend debe proporcionar la información del inventario de artículos de limpieza
// 
// CONFIGURACIÓN DEL BACKEND:
// - El backend debe estar corriendo en el puerto 4000 (configurable via REACT_APP_BACKEND_URL)
// - Endpoints requeridos:
//   * GET /api/inventario - Retorna el inventario actual de todos los productos
//   * GET /api/inventario/historico/:producto - Retorna el histórico de un producto específico
// 
// ACTUALIZACIÓN AUTOMÁTICA:
// - El frontend consulta los datos cada 20 minutos automáticamente
// - Los datos se almacenan en el estado y se actualizan en las gráficas
// 
// ESTRUCTURA DE RESPUESTA ESPERADA DEL BACKEND:
// {
//   inventario: {
//     "Escobas": { cantidad: number, data: number[] },
//     "Trapeadores": { cantidad: number, data: number[] },
//     "Desinfectantes": { cantidad: number, data: number[] },
//     "Trapos": { cantidad: number, data: number[] },
//     "Cloro": { cantidad: number, data: number[] },
//     "Bolsas de basura": { cantidad: number, data: number[] }
//   },
//   proximosVencer: [
//     { nombre: string, fechaVencimiento: string, cantidad: number }
//   ]
// }

// Add Toast component to show alerts
const Toast = ({ message, type, onClose }) => {
  useEffect(() => {
    // Configuramos un temporizador para cerrar automáticamente la alerta después de 5 segundos
    const timer = setTimeout(() => {
      onClose();
    }, 5000); // 5000 milisegundos = 5 segundos
    
    // Limpiamos el temporizador cuando el componente se desmonte o cuando cambie onClose
    return () => clearTimeout(timer);
  }, [onClose]);

  return (
    <div className={`toast ${type}`}>
      <div className="toast-content">{message}</div>
      <button className="toast-close" onClick={onClose}>✖</button>
    </div>
  );
};

// Categorías de productos de limpieza
const PRODUCTOS_LIMPIEZA = {
  ESCOBAS: 'Escobas',
  TRAPEADORES: 'Trapeadores',
  DESINFECTANTES: 'Desinfectantes',
  TRAPOS: 'Trapos',
  CLORO: 'Cloro',
  BOLSAS_BASURA: 'Bolsas de basura'
};

const Dashboard = () => {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [activePanel, setActivePanel] = useState('panel1');
  const chartRef = useRef(null);
  const historyChartRef = useRef(null);
  const [inventarioData, setInventarioData] = useState({
    [PRODUCTOS_LIMPIEZA.ESCOBAS]: { cantidad: 0, data: [] },
    [PRODUCTOS_LIMPIEZA.TRAPEADORES]: { cantidad: 0, data: [] },
    [PRODUCTOS_LIMPIEZA.DESINFECTANTES]: { cantidad: 0, data: [] },
    [PRODUCTOS_LIMPIEZA.TRAPOS]: { cantidad: 0, data: [] },
    [PRODUCTOS_LIMPIEZA.CLORO]: { cantidad: 0, data: [] },
    [PRODUCTOS_LIMPIEZA.BOLSAS_BASURA]: { cantidad: 0, data: [] }
  });
  const [productosProximosVencer, setProductosProximosVencer] = useState([]);
  const [timeLabels, setTimeLabels] = useState([]);
  // Add state for toast notifications
  const [toasts, setToasts] = useState([]);
  

  
  // Estado para los datos de la tabla solicitada
  const [tableData, setTableData] = useState([]);
  const [tableProduct, setTableProduct] = useState(PRODUCTOS_LIMPIEZA.ESCOBAS);
  const [tableLoading, setTableLoading] = useState(false);

  // Backend base URL (configurable via .env: REACT_APP_BACKEND_URL)
  const BACKEND_URL = process.env.REACT_APP_BACKEND_URL || 'http://localhost:4000';

  // Function to show toast notifications
  const showToast = (message, type = 'info') => {
    const id = Date.now();
    setToasts(prev => [...prev, { id, message, type }]);
  };

  // Function to remove a toast
  const removeToast = (id) => {
    setToasts(prev => prev.filter(toast => toast.id !== id));
  };

  // Initialize the chart and inventory data on component mount
  useEffect(() => {
    initializeChart();
    fetchInventarioData();
    
    // Configurar actualización automática cada 20 minutos (1200000 ms)
    const intervalId = setInterval(() => {
      fetchInventarioData();
    }, 1200000); // 20 minutos
    
    return () => {
      // Cleanup on component unmount
      if (historyChartRef.current) {
        historyChartRef.current.destroy();
      }
      // Limpiar el intervalo
      clearInterval(intervalId);
    };
  }, []);

  // Fetch inventory data from the backend
  const fetchInventarioData = async () => {
    try {
      const response = await axios.get(`${BACKEND_URL}/api/inventario`);
      
      if (response.data && response.data.inventario) {
        const inventario = response.data.inventario;
        
        // Actualizar el estado del inventario
        setInventarioData(prev => {
          const newData = { ...prev };
          Object.keys(inventario).forEach(producto => {
            if (newData[producto]) {
              newData[producto] = {
                ...newData[producto],
                cantidad: inventario[producto].cantidad || 0,
                data: [...(newData[producto].data || []), inventario[producto].cantidad || 0].slice(-20)
              };
            }
          });
          return newData;
        });
        
        // Verificar productos próximos a vencer
        if (response.data.proximosVencer && Array.isArray(response.data.proximosVencer)) {
          setProductosProximosVencer(response.data.proximosVencer);
          
          // Mostrar alerta para cada producto próximo a vencer
          response.data.proximosVencer.forEach(producto => {
            showToast(`Producto próximo a vencer: ${producto.nombre} - Fecha: ${producto.fechaVencimiento}`, 'warning');
          });
        }
        
        // Generar labels de tiempo (fechas)
        const currentDate = new Date();
        const timeLabels = Array(20).fill().map((_, i) => {
          const date = new Date(currentDate);
          date.setDate(date.getDate() - (19 - i));
          return date.toLocaleDateString();
        });
        setTimeLabels(timeLabels);
        
        // Actualizar el gráfico con los nuevos datos
        updateHistoryChart();
      }
    } catch (error) {
      console.error('Error al obtener datos de inventario:', error);
      showToast('Error al obtener datos de inventario. Verifique la conexión con el backend.', 'error');
    }
  };

  // Inicializar gráfico histórico
  const initializeChart = () => {
    const ctx = document.getElementById('historyChart');
    if (!ctx) return;
    
    if (historyChartRef.current) {
      historyChartRef.current.destroy();
    }
    
    // Colores para cada producto
    const colores = [
      { bg: 'rgba(0, 164, 162, 0.2)', border: 'rgba(0, 164, 162, 1)' },      // Escobas - Cyan
      { bg: 'rgba(255, 99, 132, 0.2)', border: 'rgba(255, 99, 132, 1)' },    // Trapeadores - Rosa
      { bg: 'rgba(54, 162, 235, 0.2)', border: 'rgba(54, 162, 235, 1)' },    // Desinfectantes - Azul
      { bg: 'rgba(255, 206, 86, 0.2)', border: 'rgba(255, 206, 86, 1)' },    // Trapos - Amarillo
      { bg: 'rgba(75, 192, 192, 0.2)', border: 'rgba(75, 192, 192, 1)' },    // Cloro - Verde agua
      { bg: 'rgba(153, 102, 255, 0.2)', border: 'rgba(153, 102, 255, 1)' }   // Bolsas - Púrpura
    ];
    
    // Crear un dataset para cada producto
    const datasets = Object.keys(PRODUCTOS_LIMPIEZA).map((key, index) => {
      const producto = PRODUCTOS_LIMPIEZA[key];
      return {
        label: producto,
        data: inventarioData[producto]?.data || [],
        backgroundColor: colores[index].bg,
        borderColor: colores[index].border,
        borderWidth: 2,
        tension: 0.4,
        pointRadius: 3,
        pointHoverRadius: 5
      };
    });
    
    historyChartRef.current = new Chart(ctx, {
      type: 'line',
      data: {
        labels: timeLabels,
        datasets: datasets
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        scales: {
          y: {
            beginAtZero: true,
            grid: {
              color: 'rgba(255, 255, 255, 0.1)'
            },
            ticks: {
              color: '#ccc'
            },
            title: {
              display: true,
              text: 'Cantidad de Unidades',
              color: '#fff',
              font: {
                size: 14
              }
            }
          },
          x: {
            grid: {
              color: 'rgba(255, 255, 255, 0.1)'
            },
            ticks: {
              color: '#ccc',
              maxRotation: 45,
              minRotation: 45
            },
            title: {
              display: true,
              text: 'Fecha',
              color: '#fff',
              font: {
                size: 14
              }
            }
          }
        },
        plugins: {
          legend: {
            display: true,
            position: 'top',
            labels: {
              color: '#fff',
              padding: 15,
              font: {
                size: 12
              },
              usePointStyle: true
            }
          },
          tooltip: {
            mode: 'index',
            intersect: false,
            backgroundColor: 'rgba(0, 0, 0, 0.8)',
            titleColor: '#fff',
            bodyColor: '#fff',
            borderColor: '#00a4a2',
            borderWidth: 1
          }
        },
        interaction: {
          mode: 'nearest',
          axis: 'x',
          intersect: false
        }
      }
    });
  };

  // Actualizar gráfico histórico con datos de todos los productos
  const updateHistoryChart = () => {
    if (historyChartRef.current) {
      // Colores para cada producto
      const colores = [
        { bg: 'rgba(0, 164, 162, 0.2)', border: 'rgba(0, 164, 162, 1)' },
        { bg: 'rgba(255, 99, 132, 0.2)', border: 'rgba(255, 99, 132, 1)' },
        { bg: 'rgba(54, 162, 235, 0.2)', border: 'rgba(54, 162, 235, 1)' },
        { bg: 'rgba(255, 206, 86, 0.2)', border: 'rgba(255, 206, 86, 1)' },
        { bg: 'rgba(75, 192, 192, 0.2)', border: 'rgba(75, 192, 192, 1)' },
        { bg: 'rgba(153, 102, 255, 0.2)', border: 'rgba(153, 102, 255, 1)' }
      ];
      
      // Actualizar datasets para todos los productos
      historyChartRef.current.data.datasets = Object.keys(PRODUCTOS_LIMPIEZA).map((key, index) => {
        const producto = PRODUCTOS_LIMPIEZA[key];
        return {
          label: producto,
          data: inventarioData[producto]?.data || [],
          backgroundColor: colores[index].bg,
          borderColor: colores[index].border,
          borderWidth: 2,
          tension: 0.4,
          pointRadius: 3,
          pointHoverRadius: 5
        };
      });
      
      historyChartRef.current.data.labels = timeLabels;
      historyChartRef.current.update();
    }
  };

  // Manejar el clic en pestañas
  const handleTabClick = (panelId) => {
    setActivePanel(panelId);
    
    if (panelId === 'panel2') {
      // Si cambiamos a la pestaña de histórico, actualizamos el gráfico
      setTimeout(() => {
        updateHistoryChart();
      }, 0);
    }
  };

  // Manejar cierre de sesión
  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  // Manejar la solicitud de tabla de datos
  const handleRequestTable = async () => {
    setTableLoading(true);
    try {
      const response = await axios.get(`${BACKEND_URL}/api/inventario/historico/${tableProduct}`);
      if (response.data && response.data.historico) {
        setTableData(response.data.historico);
      } else {
        setTableData([]);
      }
    } catch (error) {
      console.error('Error al obtener datos históricos:', error);
      showToast('Error al obtener datos históricos. Verifique la conexión con el backend.', 'error');
      setTableData([]);
    } finally {
      setTableLoading(false);
    }
  };



  // Exportar a Excel
  const exportToExcel = () => {
    if (!tableData.length) return;
    
    const worksheet = XLSX.utils.json_to_sheet(tableData);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, `Historial_${tableProduct}`);
    XLSX.writeFile(workbook, `Historial_${tableProduct}.xlsx`);
  };

  // Exportar a PDF
  const exportToPDF = () => {
    if (!tableData.length) return;
    
    const doc = new jsPDF();
    doc.text(`Historial de ${tableProduct}`, 14, 16);
    doc.autoTable({
      head: [Object.keys(tableData[0])],
      body: tableData.map(item => Object.values(item)),
      startY: 20,
      styles: {
        fontSize: 10,
        cellPadding: 2,
        lineWidth: 0.5
      },
      headStyles: {
        fillColor: [0, 164, 162],
        textColor: [255, 255, 255]
      }
    });
    doc.save(`Historial_${tableProduct}.pdf`);
  };



  // Renderizar tabla de datos
  const renderTablaSolicitar = () => {
    return (
      <div>
        <div className="control-panel">
          <div className="sensor-selection">
            <select 
              className="sensor-dropdown"
              value={tableProduct}
              onChange={(e) => setTableProduct(e.target.value)}
            >
              <option value={PRODUCTOS_LIMPIEZA.ESCOBAS}>{PRODUCTOS_LIMPIEZA.ESCOBAS}</option>
              <option value={PRODUCTOS_LIMPIEZA.TRAPEADORES}>{PRODUCTOS_LIMPIEZA.TRAPEADORES}</option>
              <option value={PRODUCTOS_LIMPIEZA.DESINFECTANTES}>{PRODUCTOS_LIMPIEZA.DESINFECTANTES}</option>
              <option value={PRODUCTOS_LIMPIEZA.TRAPOS}>{PRODUCTOS_LIMPIEZA.TRAPOS}</option>
              <option value={PRODUCTOS_LIMPIEZA.CLORO}>{PRODUCTOS_LIMPIEZA.CLORO}</option>
              <option value={PRODUCTOS_LIMPIEZA.BOLSAS_BASURA}>{PRODUCTOS_LIMPIEZA.BOLSAS_BASURA}</option>
            </select>
            <button className="calculate-btn" onClick={handleRequestTable} disabled={tableLoading}>
              {tableLoading ? 'Cargando...' : 'Consultar Datos'}
            </button>
          </div>
        </div>
        
        <div className="table-container">
          <table className="data-table">
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Producto</th>
                <th>Cantidad</th>
                <th>Movimiento</th>
                <th>Fecha Vencimiento</th>
                <th>Estado</th>
              </tr>
            </thead>
            <tbody>
              {tableData.length === 0 ? (
                <tr>
                  <td colSpan="6">No hay datos disponibles. Seleccione un producto y haga clic en Consultar.</td>
                </tr>
              ) : (
                tableData.map((item, index) => (
                  <tr key={index}>
                    <td>{item.fecha}</td>
                    <td>{item.producto}</td>
                    <td>{item.cantidad}</td>
                    <td>{item.movimiento}</td>
                    <td>{item.fechaVencimiento || 'N/A'}</td>
                    <td className={
                      item.estado === 'Próximo a vencer' ? 'status-warning' : 
                      item.estado === 'Vencido' ? 'status-alert' : 'status-normal'
                    }>
                      {item.estado || 'Normal'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        <div className="export-controls">
          <button className="export-btn" onClick={exportToExcel} disabled={!tableData.length}>Exportar a Excel</button>
          <button className="export-btn" onClick={exportToPDF} disabled={!tableData.length}>Exportar a PDF</button>
        </div>
      </div>
    );
  };

  // Renderizar el componente de productos próximos a vencer
  const renderProductosProximosVencer = () => {
    if (productosProximosVencer.length === 0) {
      return (
        <div className="actuator-card">
          <span className="actuator-label">Estado del Inventario</span>
          <div className="actuator-status green-led on">
            ✓
          </div>
          <span>No hay productos próximos a vencer</span>
        </div>
      );
    }

    return productosProximosVencer.map((producto, index) => (
      <div className="actuator-card" key={index}>
        <span className="actuator-label">Producto próximo a vencer</span>
        <div className="actuator-status red-led on">
          ⚠️
        </div>
        <div className="alert-details">
          <p><strong>{producto.nombre}</strong></p>
          <p>Vence: {producto.fechaVencimiento}</p>
          <p>Cantidad: {producto.cantidad}</p>
        </div>
      </div>
    ));
  };

  return (
    <div className="container">
      {/* Toast container */}
      <div id="toast-container">
        {toasts.map((toast) => (
          <Toast
            key={toast.id}
            message={toast.message}
            type={toast.type}
            onClose={() => removeToast(toast.id)}
          />
        ))}
      </div>
      
      <header>
        <h1>Sistema de Inventario de Artículos de Limpieza</h1>
        <div className="tab-navigation">
          <button 
            className={`tab-button ${activePanel === 'panel1' ? 'active' : ''}`} 
            onClick={() => handleTabClick('panel1')}
          >
            Inventario Actual
          </button>
          <button 
            className={`tab-button ${activePanel === 'panel2' ? 'active' : ''}`} 
            onClick={() => handleTabClick('panel2')}
          >
            Histórico de Inventario
          </button>
          <button 
            className={`tab-button ${activePanel === 'panel3' ? 'active' : ''}`} 
            onClick={() => handleTabClick('panel3')}
          >
            Alertas
          </button>
          <button 
            className={`tab-button ${activePanel === 'panel5' ? 'active' : ''}`} 
            onClick={() => handleTabClick('panel5')}
          >
            Consulta de Datos
          </button>
          <button 
            className="tab-button logout-btn" 
            onClick={handleLogout}
          >
            Cerrar Sesión
          </button>
        </div>
      </header>

      <main>
        {/* Panel 1: Inventario Actual */}
        <div className={`panel ${activePanel === 'panel1' ? 'active' : ''}`} id="panel1">
          <h2>Inventario Actual de Productos de Limpieza</h2>
          <div className="sensor-grid">
            {/* Escobas */}
            <div className="sensor-card">
              <div className="sensor-icon">🧹</div>
              <div className="sensor-data">
                <span className="sensor-value">{inventarioData[PRODUCTOS_LIMPIEZA.ESCOBAS].cantidad} unidades</span>
                <span className="sensor-label">{PRODUCTOS_LIMPIEZA.ESCOBAS}</span>
              </div>
            </div>

            {/* Trapeadores */}
            <div className="sensor-card">
              <div className="sensor-icon">🧽</div>
              <div className="sensor-data">
                <span className="sensor-value">{inventarioData[PRODUCTOS_LIMPIEZA.TRAPEADORES].cantidad} unidades</span>
                <span className="sensor-label">{PRODUCTOS_LIMPIEZA.TRAPEADORES}</span>
              </div>
            </div>

            {/* Desinfectantes */}
            <div className="sensor-card">
              <div className="sensor-icon">🧴</div>
              <div className="sensor-data">
                <span className="sensor-value">{inventarioData[PRODUCTOS_LIMPIEZA.DESINFECTANTES].cantidad} unidades</span>
                <span className="sensor-label">{PRODUCTOS_LIMPIEZA.DESINFECTANTES}</span>
              </div>
            </div>

            {/* Trapos */}
            <div className="sensor-card">
              <div className="sensor-icon">🧶</div>
              <div className="sensor-data">
                <span className="sensor-value">{inventarioData[PRODUCTOS_LIMPIEZA.TRAPOS].cantidad} unidades</span>
                <span className="sensor-label">{PRODUCTOS_LIMPIEZA.TRAPOS}</span>
              </div>
            </div>

            {/* Cloro */}
            <div className="sensor-card">
              <div className="sensor-icon">🧪</div>
              <div className="sensor-data">
                <span className="sensor-value">{inventarioData[PRODUCTOS_LIMPIEZA.CLORO].cantidad} unidades</span>
                <span className="sensor-label">{PRODUCTOS_LIMPIEZA.CLORO}</span>
              </div>
            </div>
            
            {/* Bolsas de basura */}
            <div className="sensor-card">
              <div className="sensor-icon">🗑️</div>
              <div className="sensor-data">
                <span className="sensor-value">{inventarioData[PRODUCTOS_LIMPIEZA.BOLSAS_BASURA].cantidad} unidades</span>
                <span className="sensor-label">{PRODUCTOS_LIMPIEZA.BOLSAS_BASURA}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Panel 2: Histórico de Inventario */}
        <div className={`panel ${activePanel === 'panel2' ? 'active' : ''}`} id="panel2">
          <h2>Histórico de Inventario - Todos los Productos</h2>
          <div className="chart-container">
            <canvas id="historyChart"></canvas>
          </div>
          <div className="chart-info">
            <p style={{ color: '#ccc', textAlign: 'center', marginTop: '20px', fontSize: '14px' }}>
              Esta gráfica se actualiza automáticamente cada 20 minutos con los datos enviados por el backend.
            </p>
          </div>
        </div>

        {/* Panel 3: Alertas */}
        <div className={`panel ${activePanel === 'panel3' ? 'active' : ''}`} id="panel3">
          <h2>Alertas de Inventario</h2>
          <div className="actuator-grid">
            {renderProductosProximosVencer()}
          </div>
        </div>
        
        {/* Panel 5: Consulta de Datos */}
        <div className={`panel ${activePanel === 'panel5' ? 'active' : ''}`} id="panel5">
          <h2>Consulta de Datos Históricos</h2>
          {renderTablaSolicitar()}
        </div>
      </main>
    </div>
  );
};

export default Dashboard;